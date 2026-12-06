/**
 * 召回层：关键词（MySQL ngram 全文索引）+ 向量（内存余弦）双路召回，RRF 融合。
 * 降级链：向量不可用 → keyword_only；关键词无结果且向量不可用 → fallback（最近在售）。
 */
const { sequelize, Item } = require('../models');
const embedding = require('./embedding.service');
const logger = require('../utils/logger');

const RECALL_SIZE = 20;   // 送入精排的候选数
const PER_PATH = 30;      // 每路取多少

/** 关键词召回：ngram 全文索引 */
async function keywordRecall(content) {
  const [rows] = await sequelize.query(
    `SELECT id, MATCH(title, description) AGAINST (? IN NATURAL LANGUAGE MODE) AS score
     FROM items
     WHERE status = 'on_sale'
       AND MATCH(title, description) AGAINST (? IN NATURAL LANGUAGE MODE) > 0
     ORDER BY score DESC
     LIMIT ${PER_PATH}`,
    { replacements: [content, content] }
  );
  return rows.map((r) => ({ id: Number(r.id), keywordScore: Number(r.score) }));
}

/** 兜底召回：最近在售 */
async function fallbackRecall() {
  const items = await Item.findAll({
    where: { status: 'on_sale' },
    attributes: ['id'],
    order: [['createdAt', 'DESC']],
    limit: RECALL_SIZE,
  });
  return items.map((i) => ({ id: Number(i.id), keywordScore: 0 }));
}

/** 向量召回：在售且已有 embedding 的物品，内存余弦 */
async function vectorRecall(content) {
  const candidates = await Item.findAll({
    where: { status: 'on_sale' },
    attributes: ['id', 'summary', 'embedding'],
    limit: 10000,
  });
  const withEmbedding = candidates.filter((c) => Array.isArray(c.embedding) && c.embedding.length);
  if (!withEmbedding.length) return [];

  const [demandVec] = await embedding.embed([content.slice(0, 500)]);
  const itemVecs = await embedding.embed(withEmbedding.map((c) => (c.summary || '').slice(0, 500)));

  return withEmbedding
    .map((c, i) => ({ id: Number(c.id), vectorScore: embedding.cosine(demandVec, itemVecs[i]) }))
    .sort((a, b) => b.vectorScore - a.vectorScore)
    .slice(0, PER_PATH);
}

/** RRF 融合：score = Σ 1/(60 + rank_i) */
function rrfFuse(lists, k = 60) {
  const fused = new Map();
  for (const list of lists) {
    list.forEach((entry, idx) => {
      const id = typeof entry === 'object' ? entry.id : entry;
      const contribution = 1 / (k + idx + 1);
      if (!fused.has(id)) fused.set(id, { id, rrf: 0 });
      fused.get(id).rrf += contribution;
    });
  }
  return [...fused.values()].sort((a, b) => b.rrf - a.rrf);
}

/**
 * 主入口：召回 Top-N 候选
 * @returns {{ ids:number[], source:string, costMs:number }}
 */
async function recall(content) {
  const start = Date.now();
  let source = 'keyword_only';
  const lists = [];

  const kw = await keywordRecall(content).catch((err) => {
    logger.warn({ err: err.message }, 'keyword recall failed');
    return [];
  });
  lists.push(kw);

  if (embedding.configured() && (await embedding.isAvailable())) {
    const vec = await vectorRecall(content).catch((err) => {
      logger.warn({ err: err.message }, 'vector recall failed, degrade to keyword');
      return [];
    });
    if (vec.length) {
      lists.push(vec);
      source = kw.length ? 'hybrid' : 'vector_only';
    }
  }

  let fused = rrfFuse(lists).slice(0, RECALL_SIZE);

  if (!fused.length) {
    source = 'fallback';
    fused = rrfFuse([fallbackRecall()]);
  }

  return { ids: fused.map((f) => f.id), source, costMs: Date.now() - start };
}

module.exports = { recall, rrfFuse, keywordRecall, vectorRecall, fallbackRecall, RECALL_SIZE };
