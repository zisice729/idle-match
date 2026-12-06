/**
 * Embedding 服务（OpenAI 兼容 /embeddings，Ollama 本地 bge-m3 或其他供应商）。
 * 未配置或服务不可用时返回 available=false，由召回层降级为纯关键词。
 * 探测结果缓存 60s，避免每次召回都探测。
 */
const config = require('../config');
const logger = require('../utils/logger');

let lastProbe = { at: 0, ok: false };

async function probe() {
  if (!config.embedding.baseUrl || !config.embedding.model) return false;
  try {
    const res = await fetch(`${config.embedding.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.embedding.apiKey ? { Authorization: `Bearer ${config.embedding.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: config.embedding.model, input: ['ping'] }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch (err) {
    logger.debug({ err: err.message }, 'embedding probe failed');
    return false;
  }
}

async function isAvailable() {
  if (Date.now() - lastProbe.at < 60000) return lastProbe.ok;
  const ok = await probe();
  lastProbe = { at: Date.now(), ok };
  return ok;
}

/** @returns {number[][]} 向量数组，顺序与输入一致 */
async function embed(texts) {
  if (!texts.length) return [];
  const res = await fetch(`${config.embedding.baseUrl}/embeddings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.embedding.apiKey ? { Authorization: `Bearer ${config.embedding.apiKey}` } : {}),
    },
    body: JSON.stringify({ model: config.embedding.model, input: texts }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`embedding upstream error HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.data
    .sort((a, b) => a.index - b.index)
    .map((d) => d.embedding);
}

/** 余弦相似度 */
function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function configured() {
  return Boolean(config.embedding.baseUrl && config.embedding.model);
}

module.exports = { isAvailable, embed, cosine, configured };
