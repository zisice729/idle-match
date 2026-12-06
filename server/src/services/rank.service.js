/**
 * 精排层：需求 + Top-20 候选 → LLM 输出每个候选 score + 理由 → 取 Top-5。
 * 防幻觉：LLM 返回的 item_id 必须在召回集内，非法剔除。
 * 降级：LLM 失败/超时 → 按召回 RRF 顺序展示，理由置降级文案。
 */
const { callLLM, llmReady, GatewayError } = require('../llm/gateway');
const { buildRankMessages, DEFAULT_VERSION, isValidVersion } = require('../llm/prompts/rank.prompt');
const { rankSchema } = require('../llm/schemas/rank.schema');
const config = require('../config');
const logger = require('../utils/logger');

const DEGRADED_REASON = '（语义精排暂不可用，按召回相关性排序）';

/**
 * @param {object} demand {id, content}
 * @param {Array} candidates 召回物品（含 id/title/category/conditionLevel/summary/description）
 * @param {number[]} recalledIds
 * @param {object} [opts] { promptVersion } 支持 v1/v2，离线评估 A/B 用；生产默认 v1
 * @returns {{ top5: Array, degraded: boolean, rankCount: number, costMs: number, promptVersion: string }}
 */
async function rank(demand, candidates, recalledIds, { promptVersion } = {}) {
  const version = isValidVersion(promptVersion) ? promptVersion : DEFAULT_VERSION;
  const start = Date.now();
  const idSet = new Set(recalledIds.map(Number));

  if (llmReady() && candidates.length) {
    try {
      const output = await callLLM({
        scene: 'ranking',
        promptVersion: version,
        messages: buildRankMessages({ demandContent: demand.content, candidates, version }),
        schema: rankSchema,
        timeoutMs: config.llm.timeoutRankMs,
        refId: demand.id,
        maxAttempts: 2,
      });

      // 防幻觉：只保留召回集内的 id
      const valid = output.results
        .filter((r) => idSet.has(Number(r.item_id)))
        .sort((a, b) => b.score - a.score);
      logger.info(
        { demandId: demand.id, llmCount: output.results.length, validCount: valid.length },
        'rank ok'
      );
      return {
        top5: valid.slice(0, 5),
        degraded: false,
        rankCount: valid.length,
        costMs: Date.now() - start,
        promptVersion: version,
      };
    } catch (err) {
      const type = err instanceof GatewayError ? err.type : 'unknown';
      logger.warn({ demandId: demand.id, type, err: err.message }, 'rank degraded -> recall order');
    }
  }

  // 降级路径：按召回顺序
  return {
    top5: recalledIds.slice(0, 5).map((id) => ({ item_id: Number(id), score: null, reason: DEGRADED_REASON })),
    degraded: true,
    rankCount: 0,
    costMs: Date.now() - start,
    promptVersion: null,
  };
}

module.exports = { rank, DEGRADED_REASON };
