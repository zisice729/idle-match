/**
 * 向量回填脚本：为所有在售且缺 embedding 的物品生成 summary 向量。
 * 用法: node scripts/backfill-embeddings.js [--limit N]
 * 幂等：已有向量的物品跳过；embedding 服务不可用时直接退出并提示。
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
require('dotenv').config();

const { sequelize, Item } = require('../src/models');
const embedding = require('../src/services/embedding.service');
const logger = require('../src/utils/logger');

async function main() {
  const argLimit = process.argv.includes('--limit')
    ? Number(process.argv[process.argv.indexOf('--limit') + 1])
    : Infinity;

  const authed = await sequelize.authenticate().then(() => true).catch(() => false);
  if (!authed) {
    console.error('数据库不可达');
    process.exit(1);
  }

  if (!embedding.configured()) {
    console.error('EMBEDDING_BASE_URL / EMBEDDING_MODEL 未配置');
    process.exit(1);
  }
  if (!(await embedding.isAvailable())) {
    console.error('embedding 服务不可用（检查 Ollama 是否已启动: start-ollama.cmd）');
    process.exit(1);
  }

  const items = await Item.findAll({
    where: { status: 'on_sale' },
    attributes: ['id', 'title', 'summary', 'description', 'embedding'],
  });
  const pending = items.filter((i) => !Array.isArray(i.embedding) || !i.embedding.length);
  console.log(`在售物品 ${items.length} 件，其中待回填 ${pending.length} 件`);

  let done = 0;
  const BATCH = 16;
  for (let i = 0; i < Math.min(pending.length, argLimit); i += BATCH) {
    const batch = pending.slice(i, i + BATCH);
    // 文本 = summary 优先，缺省用 title+description 截断
    const texts = batch.map((it) =>
      (it.summary || `${it.title} ${it.description}`).slice(0, 500)
    );
    // eslint-disable-next-line no-await-in-loop
    const vecs = await embedding.embed(texts);
    for (let j = 0; j < batch.length; j++) {
      // eslint-disable-next-line no-await-in-loop
      await batch[j].update({ embedding: vecs[j] });
      done += 1;
    }
    console.log(`  已回填 ${done}/${Math.min(pending.length, argLimit)}`);
  }

  console.log(`回填完成，共 ${done} 件`);
  await sequelize.close();
}

main().catch((err) => {
  logger.error({ err: err.message }, 'backfill failed');
  console.error('回填失败:', err.message);
  process.exit(1);
});
