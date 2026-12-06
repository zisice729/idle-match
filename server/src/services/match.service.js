/**
 * 匹配编排器：召回 → 精排 → match_logs 落库；提供结果查询、不相关反馈、重新匹配。
 */
const { Item, User, MatchLog, LowQualityMatch } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');
const recallService = require('./recall.service');
const rankService = require('./rank.service');
const { ApiError, CODE } = require('../utils/response');

/** 执行一次完整匹配并写 match_log */
async function runMatch(demand) {
  const { ids, source, costMs: recallCostMs } = await recallService.recall(demand.content);
  const candidates = ids.length
    ? await Item.findAll({ where: { id: ids, status: 'on_sale' } })
    : [];

  // 保持召回顺序（降级时即相关性顺序）
  const order = new Map(ids.map((id, i) => [Number(id), i]));
  candidates.sort(
    (a, b) => (order.get(Number(a.id)) ?? 9999) - (order.get(Number(b.id)) ?? 9999)
  );

  const rankResult = await rankService.rank(demand, candidates, ids);

  const log = await MatchLog.create({
    demandId: demand.id,
    userId: demand.userId,
    recallCount: ids.length,
    recallSource: source,
    recallCostMs,
    rankCount: rankResult.rankCount,
    rankDegraded: rankResult.degraded,
    rankCostMs: rankResult.costMs,
    llmModel: rankResult.degraded ? null : config.llm.model,
    promptVersion: rankResult.promptVersion,
    top5Items: rankResult.top5,
    clicked: false,
  });

  logger.info(
    { demandId: demand.id, source, recall: ids.length, degraded: rankResult.degraded },
    'match done'
  );
  return log;
}

/** 查询匹配结果（Top-5 + 物品详情），标记 clicked */
async function getMatches(userId, demandId) {
  const { Demand } = require('../models');
  const demand = await Demand.findByPk(demandId);
  if (!demand) throw new ApiError(CODE.NOT_FOUND, '需求不存在');
  if (String(demand.userId) !== String(userId)) {
    throw new ApiError(CODE.FORBIDDEN, '无权查看该需求');
  }

  const log = await MatchLog.findOne({
    where: { demandId },
    order: [['createdAt', 'DESC']],
  });
  if (!log) throw new ApiError(CODE.NOT_FOUND, '该需求尚未执行匹配');

  const top5 = log.top5Items || [];
  const itemIds = top5.map((t) => Number(t.item_id));
  const items = itemIds.length
    ? await Item.findAll({
        where: { id: itemIds },
        include: [{ model: User, attributes: ['id', 'nickname'], as: 'owner' }],
      })
    : [];
  const itemMap = new Map(items.map((i) => [Number(i.id), i]));

  if (!log.clicked) await log.update({ clicked: true });

  return {
    matchLogId: log.id,
    recallSource: log.recallSource,
    recallCount: log.recallCount,
    rankDegraded: log.rankDegraded,
    createdAt: log.createdAt,
    results: top5.map((t) => {
      const item = itemMap.get(Number(t.item_id));
      return {
        itemId: t.item_id,
        score: t.score,
        reason: t.reason,
        item: item
          ? {
              id: item.id,
              title: item.title,
              summary: item.summary,
              category: item.category,
              conditionLevel: item.conditionLevel,
              images: item.images,
              location: item.location,
              owner: item.owner ? { id: item.owner.id, nickname: item.owner.nickname } : null,
            }
          : null, // 物品可能在匹配后被下架
      };
    }),
  };
}

/** 用户点击"不相关" → 记录低质量匹配 */
async function feedback(userId, { demandId, itemId, score, reason }) {
  const { Demand } = require('../models');
  const demand = await Demand.findByPk(demandId);
  if (!demand) throw new ApiError(CODE.NOT_FOUND, '需求不存在');
  if (String(demand.userId) !== String(userId)) {
    throw new ApiError(CODE.FORBIDDEN, '无权操作该需求');
  }
  const item = await Item.findByPk(itemId);
  if (!item) throw new ApiError(CODE.NOT_FOUND, '物品不存在');

  const [rec, created] = await LowQualityMatch.findOrCreate({
    where: { demandId, itemId },
    defaults: { score: score ?? null, reason: reason ?? null },
  });
  if (!created) {
    await rec.update({ score: score ?? rec.score, reason: reason ?? rec.reason });
  }
  return rec;
}

// ---- 重新匹配限流：每用户 1 次/分钟 ----
const lastRematch = new Map();
function checkRematchLimit(userId) {
  const now = Date.now();
  const last = lastRematch.get(String(userId)) || 0;
  if (now - last < 60000) {
    throw new ApiError(CODE.RATE_LIMITED, '重新匹配过于频繁，请 1 分钟后再试');
  }
  lastRematch.set(String(userId), now);
}

async function rematch(userId, demandId) {
  checkRematchLimit(userId);
  const { Demand } = require('../models');
  const demand = await Demand.findByPk(demandId);
  if (!demand) throw new ApiError(CODE.NOT_FOUND, '需求不存在');
  if (String(demand.userId) !== String(userId)) {
    throw new ApiError(CODE.FORBIDDEN, '无权操作该需求');
  }
  if (demand.status !== 'matching') {
    throw new ApiError(CODE.STATE_CONFLICT, '需求已完成或关闭，无法重新匹配');
  }
  return runMatch(demand);
}

module.exports = { runMatch, getMatches, feedback, rematch };
