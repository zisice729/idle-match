const { Demand } = require('../models');
const { ApiError, CODE } = require('../utils/response');
const matchService = require('./match.service');
const logger = require('../utils/logger');

/**
 * 需求发布：落库后同步执行召回-精排（P95 目标 < 8s），结果写入 match_logs。
 * 匹配失败不阻塞发布（需求已保存，可通过 /demands/rematch 重试）。
 */
async function create(userId, content) {
  const demand = await Demand.create({ userId, content, status: 'matching' });
  try {
    await matchService.runMatch(demand);
  } catch (err) {
    logger.error({ demandId: demand.id, err: err.message }, 'match on create failed');
  }
  return demand;
}

async function mine(userId, { page, pageSize }) {
  const { rows, count } = await Demand.findAndCountAll({
    where: { userId },
    order: [['createdAt', 'DESC']],
    offset: (page - 1) * pageSize,
    limit: pageSize,
  });
  return { total: count, page, pageSize, list: rows };
}

async function detail(userId, id) {
  const demand = await Demand.findByPk(id);
  if (!demand) throw new ApiError(CODE.NOT_FOUND, '需求不存在');
  if (String(demand.userId) !== String(userId)) throw new ApiError(CODE.FORBIDDEN, '无权查看该需求');
  return demand;
}

module.exports = { create, mine, detail, getMatches: matchService.getMatches, feedback: matchService.feedback, rematch: matchService.rematch };
