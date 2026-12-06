const { Demand } = require('../models');
const { ApiError, CODE } = require('../utils/response');

/**
 * P1 阶段：需求仅做发布与查询。
 * P3 接入召回-精排后，create 将触发匹配链路并写入 match_logs。
 */
async function create(userId, content) {
  return Demand.create({ userId, content, status: 'matching' });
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

module.exports = { create, mine, detail };
