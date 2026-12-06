/**
 * 离线评估执行器：受控语料池（eval 用户物品）→ 受限关键词召回 Top-20 → LLM 精排。
 * 指标：Hit@5 / Precision@5 / Recall@5 / MRR；支持提示词 A/B（v1/v2）与模型切换。
 *
 * 用法（在 eval/ 目录）:
 *   node run.js --prompt v1                      # 单配置评估
 *   node run.js --compare                        # v1 vs v2 对比，输出 Markdown 表
 *   node run.js --prompt v1 --model deepseek-v4-pro --limit 5   # 快速试跑
 *
 * 复用生产链路：recall 的关键词 SQL + RRF 融合、rank.service（网关/重试/审计全走同一套），
 * 差异仅是召回池限定为 eval 语料用户，保证可复现。
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'silent'; // 评估输出只要进度行

// --model 需在 config 加载前生效（dotenv 不覆盖已有环境变量）
const argv = process.argv.slice(2);
function argOf(name, def) {
  const i = argv.indexOf(`--${name}`);
  if (i === -1 || i + 1 >= argv.length) return def;
  const v = argv[i + 1];
  return v.startsWith('--') ? true : v;
}
const wantModel = argOf('model');
if (typeof wantModel === 'string') process.env.LLM_MODEL = wantModel;
// 离线评估不受生产 30 次/分钟限流约束（批量跑 64 次调用会被限流打成降级，扭曲指标）
process.env.LLM_RATE_LIMIT_PER_MIN = '600';

const fs = require('fs');
const path = require('path');
const { sequelize, Item, User } = require('../server/src/models');
const recallService = require('../server/src/services/recall.service');
const rankService = require('../server/src/services/rank.service');
const { PROMPTS, isValidVersion, DEFAULT_VERSION } = require('../server/src/llm/prompts/rank.prompt');
const { ITEMS } = require('./corpus');
const dataset = require('./dataset.json');

const EVAL_STUDENT_NO = 'EV00000001';
const RECALL_SIZE = 20;

// ---- 指标计算（纯函数，便于单测）----
/**
 * @param {number[]} topIds 精排 Top-5 的物品 id（按顺序）
 * @param {number[]} relevantIds 标注相关物品 id
 * @returns {{ hit:boolean, precisionAt5:number, recallAt5:number, rr:number, firstHitRank:number|null }}
 */
function computeMetrics(topIds, relevantIds) {
  const relSet = new Set(relevantIds.map(Number));
  const top = topIds.slice(0, 5).map(Number);
  const hits = top.filter((id) => relSet.has(id));
  let rr = 0;
  let firstHitRank = null;
  top.forEach((id, i) => {
    if (relSet.has(id) && firstHitRank === null) {
      firstHitRank = i + 1;
      rr = 1 / (i + 1);
    }
  });
  return {
    hit: hits.length > 0,
    precisionAt5: hits.length / 5,
    recallAt5: relevantIds.length ? hits.length / relevantIds.length : 0,
    rr,
    firstHitRank,
  };
}

// ---- 受限召回：与 recall.service.keywordRecall 同 SQL，仅限定 eval 语料池 ----
async function evalRecall(content, evalUserId) {
  const start = Date.now();
  const [rows] = await sequelize.query(
    `SELECT id, MATCH(title, description) AGAINST (:q IN NATURAL LANGUAGE MODE) AS score
     FROM items
     WHERE status = 'on_sale' AND user_id = :uid
       AND MATCH(title, description) AGAINST (:q IN NATURAL LANGUAGE MODE) > 0
     ORDER BY score DESC
     LIMIT ${RECALL_SIZE}`,
    { replacements: { q: content, uid: evalUserId } }
  );
  let fused;
  if (rows.length) {
    // 单路 RRF（与生产同一融合函数）
    fused = recallService
      .rrfFuse([rows.map((r) => ({ id: Number(r.id), keywordScore: Number(r.score) }))])
      .slice(0, RECALL_SIZE);
  } else {
    // fallback：语料池全量（40 ≤ 50，RRF 顺序即创建序）
    fused = recallService.rrfFuse([ITEMS.map((it, i) => ({ id: i + 1 }))]).slice(0, RECALL_SIZE);
  }
  return { ids: fused.map((f) => f.id), source: rows.length ? 'keyword_only' : 'fallback', costMs: Date.now() - start };
}

// ---- 单配置评估 ----
async function runEval({ promptVersion, limit }) {
  const evalUser = await User.findOne({ where: { studentNo: EVAL_STUDENT_NO } });
  if (!evalUser) throw new Error('评估语料不存在，请先执行 node eval/seed-corpus.js');
  const candidatesPool = await Item.findAll({
    where: { userId: evalUser.id, status: 'on_sale' },
    attributes: ['id', 'title', 'description', 'category', 'conditionLevel', 'summary'],
  });
  const poolById = new Map(candidatesPool.map((p) => [Number(p.id), p]));

  // dataset relevant key -> id
  const samples = limit ? dataset.samples.slice(0, limit) : dataset.samples;
  const samplesWithIds = samples.map((s) => ({
    ...s,
    relevantIds: s.relevant.map((k) => pool.keyId[k]).filter(Boolean),
  }));

  const results = [];
  for (const s of samplesWithIds) {
    const { ids } = await evalRecall(s.query, evalUser.id);
    const candidates = ids.map((id) => poolById.get(id)).filter(Boolean);
    const rankRes = await rankService.rank(
      { id: s.id, content: s.query },
      candidates,
      ids,
      { promptVersion }
    );
    const topIds = rankRes.top5.map((t) => Number(t.item_id));
    const m = computeMetrics(topIds, s.relevantIds);
    results.push({
      sampleId: s.id,
      query: s.query,
      relevant: s.relevant,
      relevantIds: s.relevantIds,
      top5: rankRes.top5.map((t) => ({ item_id: t.item_id, score: t.score, reason: t.reason })),
      degraded: rankRes.degraded,
      costMs: rankRes.costMs,
      metrics: m,
    });
    const mark = m.hit ? '✓' : '✗';
    const hitTitle = m.firstHitRank
      ? `#${m.firstHitRank} ${poolById.get(topIds[m.firstHitRank - 1])?.title || ''}`
      : 'miss';
    console.log(`${mark} [${s.id}] P@5=${m.precisionAt5.toFixed(2)} R=${m.recallAt5.toFixed(2)} first-hit=${hitTitle} | ${s.query}`);
  }

  const n = results.length;
  const agg = {
    samples: n,
    promptVersion,
    model: process.env.LLM_MODEL,
    hitAt5: results.filter((r) => r.metrics.hit).length / n,
    precisionAt5: results.reduce((a, r) => a + r.metrics.precisionAt5, 0) / n,
    recallAt5: results.reduce((a, r) => a + r.metrics.recallAt5, 0) / n,
    mrr: results.reduce((a, r) => a + r.metrics.rr, 0) / n,
    degradedCount: results.filter((r) => r.degraded).length,
    avgRankCostMs: Math.round(results.reduce((a, r) => a + r.costMs, 0) / n),
  };
  return { agg, results };
}

// ---- 主流程 ----
async function main() {
  // key -> id 映射
  const idmap = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'corpus-idmap.json'), 'utf8'));
  ITEMS.forEach((it) => { pool.keyId[it.key] = idmap.keyMap[it.key]; });

  const compare = argv.includes('--compare');
  const promptVersion = argOf('prompt', DEFAULT_VERSION);
  const limit = parseInt(argOf('limit', '0'), 10) || undefined;
  const outDir = path.resolve(__dirname, 'results');
  fs.mkdirSync(outDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  if (compare) {
    const runs = {};
    for (const v of Object.keys(PROMPTS)) {
      console.log(`\n===== prompt ${v} =====`);
      runs[v] = await runEval({ promptVersion: v, limit });
    }
    // 对比 Markdown
    const md = [
      '# 精排提示词 A/B 对比（受控语料 40 件 / 32 组标注样本）',
      '',
      `> 模型: ${process.env.LLM_MODEL}｜评估时间: ${new Date().toLocaleString('zh-CN')}｜链路: 关键词召回 Top-20 → LLM 精排 Top-5`,
      '',
      '| 指标 | ' + Object.keys(runs).map((v) => `v${v.slice(1)} (${v})`).join(' | ') + ' |',
      '|---|' + Object.keys(runs).map(() => '---').join('|') + '|',
      ...['hitAt5', 'precisionAt5', 'recallAt5', 'mrr'].map((k) => {
        const label = { hitAt5: 'Hit@5', precisionAt5: 'Precision@5', recallAt5: 'Recall@5', mrr: 'MRR' }[k];
        return `| ${label} | ` + Object.values(runs).map((r) => `${(r.agg[k] * 100).toFixed(1)}%`).join(' | ') + ' |';
      }),
      `| 平均精排耗时 | ` + Object.values(runs).map((r) => `${r.agg.avgRankCostMs} ms`).join(' | ') + ' |',
      `| 精排降级次数 | ` + Object.values(runs).map((r) => `${r.agg.degradedCount}/${r.agg.samples}`).join(' | ') + ' |',
    ].join('\n');
    const mdPath = path.join(outDir, `comparison-${ts}.md`);
    fs.writeFileSync(mdPath, md, 'utf8');
    for (const [v, r] of Object.entries(runs)) {
      fs.writeFileSync(path.join(outDir, `detail-${v}-${ts}.json`), JSON.stringify(r, null, 2), 'utf8');
    }
    console.log('\n' + md);
    console.log(`\nsaved: ${mdPath}`);
  } else {
    if (!isValidVersion(promptVersion)) throw new Error(`未知提示词版本 ${promptVersion}（可用: ${Object.keys(PROMPTS)}）`);
    const run = await runEval({ promptVersion, limit });
    const jsonPath = path.join(outDir, `detail-${promptVersion}-${ts}.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(run, null, 2), 'utf8');
    console.log('\n===== 汇总 =====');
    console.log(JSON.stringify(run.agg, null, 2));
    console.log(`saved: ${jsonPath}`);
  }
  await sequelize.close();
}

// pool：dataset key -> id 的映射容器（main 内填充）
const pool = { keyId: {} };

main().catch((err) => {
  console.error('eval failed:', err.message);
  process.exit(1);
});
