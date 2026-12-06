/**
 * 特征提取异步任务（P1 占位实现）。
 * - 未配置 LLM（无 LLM_API_KEY）：降级路径——直接上架，标签待人工补充
 * - P2 接入 LLM 网关后：调用提取 → 校验 → 成功写标签并上架 / 失败重试 → 降级
 * 进程内队列：失败指数退避重试（30s/2min/10min），服务重启后由扫描兜底。
 */
const { Item } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');
const { callLLM, llmReady, GatewayError } = require('../llm/gateway');
const extractionPrompt = require('../llm/prompts/extraction.prompt');
const { buildExtractionMessages } = extractionPrompt;
const EXTRACTION_PROMPT_VERSION = extractionPrompt.VERSION;
const { extractionSchema } = require('../llm/schemas/extraction.schema');
const embedding = require('../services/embedding.service');

const RETRY_DELAYS_MS = [30 * 1000, 2 * 60 * 1000, 10 * 60 * 1000];
const queue = []; // [{itemId, attempt}]
let draining = false;

function enqueueExtraction(itemId) {
  queue.push({ itemId, attempt: 0 });
  logger.info({ itemId, queueLen: queue.length }, 'extraction enqueued');
  setImmediate(drain);
}

async function drain() {
  if (draining) return;
  draining = true;
  try {
    while (queue.length > 0) {
      const task = queue.shift();
      try {
        await processOne(task);
      } catch (err) {
        handleFailure(task, err);
      }
    }
  } finally {
    draining = false;
  }
}

async function processOne({ itemId }) {
  const item = await Item.findByPk(itemId);
  if (!item || item.status !== 'pending_extract') return; // 已下架/已处理则跳过

  if (!llmReady()) {
    // 降级：无 LLM 配置，直接上架，标签待人工补充
    await item.update({ status: 'on_sale', tagStatus: 'pending_manual' });
    logger.info({ itemId }, 'extraction degraded -> on_sale (no LLM config)');
    return;
  }

  const tags = await callLLM({
    scene: 'extraction',
    promptVersion: EXTRACTION_PROMPT_VERSION,
    messages: buildExtractionMessages({ title: item.title, description: item.description }),
    schema: extractionSchema,
    timeoutMs: config.llm.timeoutExtractionMs,
    refId: item.id,
  });

  await item.update({
    category: tags.category,
    scenarios: tags.scenarios,
    attributes: tags.attributes,
    conditionLevel: tags.condition,
    summary: tags.summary,
    tagStatus: 'extracted',
    status: 'on_sale',
  });

  // 尽力而为生成向量（embedding 未配置/失败时留空，召回自动降级为关键词）
  if (embedding.configured()) {
    try {
      const [vec] = await embedding.embed([tags.summary]);
      await item.update({ embedding: vec });
    } catch (err) {
      logger.warn({ itemId, err: err.message }, 'embedding after extraction failed');
    }
  }
  logger.info(
    { itemId, category: tags.category, condition: tags.condition },
    'extraction ok -> on_sale'
  );
}

async function degradedPublish(itemId) {
  // 保留原始描述，标记待人工补充，照常上架
  await Item.update(
    { status: 'on_sale', tagStatus: 'pending_manual' },
    { where: { id: itemId, status: 'pending_extract' } }
  );
  logger.warn({ itemId }, 'extraction degraded -> on_sale (pending_manual)');
}

function handleFailure(task, err) {
  const { itemId, attempt } = task;
  const type = err instanceof GatewayError ? err.type : 'unknown';
  logger.warn({ itemId, attempt, type, err: err.message }, 'extraction failed');
  if (attempt < RETRY_DELAYS_MS.length) {
    const delay = RETRY_DELAYS_MS[attempt];
    setTimeout(() => {
      queue.push({ itemId, attempt: attempt + 1 });
      setImmediate(drain);
    }, delay).unref();
  } else {
    degradedPublish(itemId).catch(() => {});
  }
}

/** 启动时兜底：处理服务重启遗留的 pending_extract 任务 */
async function recoverStuck() {
  if (!llmReady()) {
    // 未配置 LLM 时也兜底：把卡住的物品直接降级上架
    await Item.update(
      { status: 'on_sale', tagStatus: 'pending_manual' },
      { where: { status: 'pending_extract' } }
    );
    return;
  }
  const stuck = await Item.findAll({ where: { status: 'pending_extract' }, limit: 100 });
  for (const item of stuck) {
    enqueueExtraction(item.id);
  }
  if (stuck.length) logger.info({ count: stuck.length }, 'recovered stuck extraction tasks');
}

module.exports = { enqueueExtraction, recoverStuck };
