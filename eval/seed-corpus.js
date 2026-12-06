/**
 * 评估语料种子：建 eval 专属用户 + 40 件受控物品（幂等，可重复执行）。
 * 用法: node eval/seed-corpus.js（在仓库根目录）或 cd server && node ../eval/seed-corpus.js
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'development';

const { sequelize, User, Item } = require('../server/src/models');
const { ITEMS } = require('./corpus');

const EVAL_STUDENT_NO = 'EV00000001';
const EVAL_EMAIL = 'eval-corpus@test.edu.cn';

async function main() {
  await sequelize.authenticate(); // 失败会抛异常，成功返回 undefined

  let user = await User.findOne({ where: { studentNo: EVAL_STUDENT_NO } });
  if (!user) {
    user = await User.create({
      studentNo: EVAL_STUDENT_NO,
      email: EVAL_EMAIL,
      emailVerified: true,
      passwordHash: 'eval-no-login', // 不用于登录（bcrypt 非法哈希无法通过验证）
      nickname: '评估语料专用号',
      role: 'user',
    });
    console.log(`created eval user #${user.id}`);
  }

  // 幂等：清掉旧语料重插（key 保存在 title 前缀不行——用映射表？改用 description 不可靠。
  // 简单方案：eval 用户名下物品全删重插，key 与 id 的映射通过返回值给出。）
  const deleted = await Item.destroy({ where: { userId: user.id } });

  const rows = await Item.bulkCreate(
    ITEMS.map((it) => ({
      userId: user.id,
      title: it.title,
      description: it.description,
      images: null,
      location: '评估语料',
      status: 'on_sale',
      category: it.category,
      scenarios: null,
      attributes: null,
      conditionLevel: it.condition,
      summary: it.summary,
      embedding: null,
      tagStatus: 'manual_fixed',
    })),
    { returning: true }
  );

  // key -> id 映射按插入顺序对应（bulkCreate 保序）
  const keyMap = {};
  ITEMS.forEach((it, i) => { keyMap[it.key] = rows[i].id; });
  require('fs').writeFileSync(
    require('path').resolve(__dirname, 'corpus-idmap.json'),
    JSON.stringify({ userId: user.id, deleted, count: rows.length, keyMap }, null, 2)
  );

  console.log(`seeded ${rows.length} eval items (deleted ${deleted} old), id map -> eval/corpus-idmap.json`);
  await sequelize.close();
}

main().catch((err) => {
  console.error('seed failed:', err.message);
  process.exit(1);
});
