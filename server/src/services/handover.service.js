/**
 * P4 交接闭环：确认交换 → 请求(48h) → 物品方同意/拒绝 → 交接记录 + 状态流转。
 *
 * 状态机：
 *   confirm  : demand(matching→awaiting_confirm) + item(on_sale→handover_pending) + request(pending)
 *   accept   : request→accepted + item→handed_over + demand→completed + 交接记录
 *   reject   : request→rejected + item→on_sale + demand→matching
 *   cancel   : request→rejected(需求方取消) + item→on_sale + demand→matching
 *   expire   : request→expired(48h 未处理) + item→on_sale + demand→matching
 * 所有状态流转均用带 where 条件的守卫更新，避免并发下的竞态。
 */
const { Op } = require('sequelize');
const { sequelize, Item, Demand, HandoverRequest, HandoverRecord, MatchLog, User } = require('../models');
const { ApiError, CODE } = require('../utils/response');
const logger = require('../utils/logger');

const REQUEST_TTL_MS = 48 * 3600 * 1000; // 48 小时未处理自动过期

// ---- 状态回滚：请求终结后物品/需求归位（守卫更新，仅在对应状态时生效） ----
async function rollbackAfterClose(request, t) {
  await Item.update(
    { status: 'on_sale' },
    { where: { id: request.itemId, status: 'handover_pending' }, transaction: t }
  );
  await Demand.update(
    { status: 'matching' },
    { where: { id: request.demandId, status: 'awaiting_confirm' }, transaction: t }
  );
}

// ---- 需求方确认交换 ----
async function confirm(userId, { demandId, itemId }) {
  const demand = await Demand.findByPk(demandId);
  if (!demand) throw new ApiError(CODE.NOT_FOUND, '需求不存在');
  if (String(demand.userId) !== String(userId)) throw new ApiError(CODE.FORBIDDEN, '无权操作该需求');

  // 同需求幂等：确认同一物品直接返回已有请求
  // （须在状态/物品检查之前：重复确认时 demand 已是 awaiting_confirm、item 已锁定）
  const dup = await HandoverRequest.findOne({
    where: { demandId, status: { [Op.in]: ['pending', 'accepted'] } },
  });
  if (dup) {
    if (Number(dup.itemId) === Number(itemId)) return dup;
    throw new ApiError(CODE.STATE_CONFLICT, '该需求已确认其他物品，请先等待其处理或取消');
  }

  if (demand.status !== 'matching') {
    throw new ApiError(CODE.STATE_CONFLICT, '需求当前状态无法确认交换');
  }

  const item = await Item.findByPk(itemId);
  if (!item) throw new ApiError(CODE.NOT_FOUND, '物品不存在');
  if (String(item.userId) === String(userId)) throw new ApiError(CODE.PARAM_ERROR, '不能确认自己的物品');
  if (item.status !== 'on_sale') throw new ApiError(CODE.STATE_CONFLICT, '物品当前不可交换');

  // 必须出现在该需求最近一次匹配结果的 Top-5 中（防止绕过匹配链路直接确认）
  const log = await MatchLog.findOne({ where: { demandId }, order: [['createdAt', 'DESC']] });
  const inTop5 = log && (log.top5Items || []).some((t) => Number(t.item_id) === Number(itemId));
  if (!inTop5) throw new ApiError(CODE.PARAM_ERROR, '该物品不在匹配结果中，无法确认');

  // 物品级互斥：同一物品只允许一个进行中的请求
  const itemLock = await HandoverRequest.findOne({ where: { itemId, status: 'pending' } });
  if (itemLock) throw new ApiError(CODE.STATE_CONFLICT, '该物品已被其他需求锁定，请稍后再试');

  return sequelize.transaction(async (t) => {
    // 守卫更新：仅当物品仍为 on_sale 时锁定，防并发抢单
    const [locked] = await Item.update(
      { status: 'handover_pending' },
      { where: { id: item.id, status: 'on_sale' }, transaction: t }
    );
    if (!locked) throw new ApiError(CODE.STATE_CONFLICT, '物品状态已变化，请刷新后重试');

    const request = await HandoverRequest.create(
      {
        demandId,
        itemId,
        requesterId: userId,
        ownerId: item.userId,
        status: 'pending',
        expiresAt: new Date(Date.now() + REQUEST_TTL_MS),
      },
      { transaction: t }
    );
    await demand.update({ status: 'awaiting_confirm' }, { transaction: t });
    if (log) {
      await log.update({ confirmedItemId: itemId }, { transaction: t });
    }
    logger.info({ requestId: request.id, demandId, itemId }, 'handover confirmed');
    return request;
  });
}

// ---- 需求列表（我发起的 / 我收到的） ----
async function listRequests(userId, perspective) {
  await sweepExpired();
  const where = perspective === 'incoming' ? { ownerId: userId } : { requesterId: userId };
  const rows = await HandoverRequest.findAll({
    where,
    order: [['createdAt', 'DESC']],
    limit: 100,
  });
  if (!rows.length) return { total: 0, list: [] };

  const userIds = [...new Set(rows.flatMap((r) => [Number(r.requesterId), Number(r.ownerId)]))];
  const users = await User.findAll({
    where: { id: { [Op.in]: userIds } },
    attributes: ['id', 'nickname'],
  });
  const userMap = new Map(users.map((u) => [Number(u.id), u.nickname]));

  const itemIds = [...new Set(rows.map((r) => Number(r.itemId)))];
  const items = await Item.findAll({
    where: { id: { [Op.in]: itemIds } },
    attributes: ['id', 'title', 'images', 'conditionLevel'],
  });
  const itemMap = new Map(items.map((i) => [Number(i.id), i]));

  const demandIds = [...new Set(rows.map((r) => Number(r.demandId)))];
  const demands = await Demand.findAll({
    where: { id: { [Op.in]: demandIds } },
    attributes: ['id', 'content'],
  });
  const demandMap = new Map(demands.map((d) => [Number(d.id), d.content]));

  return {
    total: rows.length,
    list: rows.map((r) => ({
      id: r.id,
      status: r.status,
      itemId: r.itemId,
      itemTitle: itemMap.get(Number(r.itemId))?.title || null,
      itemImages: itemMap.get(Number(r.itemId))?.images || null,
      demandId: r.demandId,
      demandContent: demandMap.get(Number(r.demandId)) || null,
      requester: { id: r.requesterId, nickname: userMap.get(Number(r.requesterId)) || null },
      owner: { id: r.ownerId, nickname: userMap.get(Number(r.ownerId)) || null },
      expiresAt: r.expiresAt,
      createdAt: r.createdAt,
    })),
  };
}

// ---- 物品方同意（需要交接地点）/ 拒绝；需求方取消 ----
async function decide(userId, { id, action, location, remark }) {
  const request = await HandoverRequest.findByPk(id);
  if (!request) throw new ApiError(CODE.NOT_FOUND, '交接请求不存在');
  if (request.status === 'expired') throw new ApiError(CODE.STATE_CONFLICT, '请求已过期');
  if (request.status !== 'pending') {
    throw new ApiError(CODE.STATE_CONFLICT, `请求已${request.status === 'accepted' ? '同意' : '关闭'}，无法重复处理`);
  }
  if (request.expiresAt && new Date(request.expiresAt) < new Date()) {
    await expireOne(request);
    throw new ApiError(CODE.STATE_CONFLICT, '请求已超时过期');
  }

  if (action === 'cancel') {
    if (String(request.requesterId) !== String(userId)) {
      throw new ApiError(CODE.FORBIDDEN, '只有需求发起方可取消');
    }
    await sequelize.transaction(async (t) => {
      const [closed] = await HandoverRequest.update(
        { status: 'rejected' },
        { where: { id: request.id, status: 'pending' }, transaction: t }
      );
      if (!closed) throw new ApiError(CODE.STATE_CONFLICT, '请求状态已变化');
      await rollbackAfterClose(request, t);
    });
    logger.info({ requestId: id }, 'handover cancelled by requester');
    return { request, record: null };
  }

  // accept / reject 仅物品方可操作
  if (String(request.ownerId) !== String(userId)) {
    throw new ApiError(CODE.FORBIDDEN, '只有物品所有方可处理该请求');
  }

  if (action === 'reject') {
    await sequelize.transaction(async (t) => {
      const [closed] = await HandoverRequest.update(
        { status: 'rejected' },
        { where: { id: request.id, status: 'pending' }, transaction: t }
      );
      if (!closed) throw new ApiError(CODE.STATE_CONFLICT, '请求状态已变化');
      await rollbackAfterClose(request, t);
    });
    logger.info({ requestId: id }, 'handover rejected');
    return { request, record: null };
  }

  // accept：创建交接记录，物品终态 handed_over，需求 completed
  return sequelize.transaction(async (t) => {
    const [accepted] = await HandoverRequest.update(
      { status: 'accepted' },
      { where: { id: request.id, status: 'pending' }, transaction: t }
    );
    if (!accepted) throw new ApiError(CODE.STATE_CONFLICT, '请求状态已变化');

    const [handed] = await Item.update(
      { status: 'handed_over' },
      { where: { id: request.itemId, status: 'handover_pending' }, transaction: t }
    );
    if (!handed) throw new ApiError(CODE.STATE_CONFLICT, '物品状态已变化');

    await Demand.update(
      { status: 'completed' },
      { where: { id: request.demandId, status: 'awaiting_confirm' }, transaction: t }
    );

    const record = await HandoverRecord.create(
      {
        requestId: request.id,
        itemId: request.itemId,
        demanderId: request.requesterId,
        ownerId: request.ownerId,
        location,
        remark: remark || null,
      },
      { transaction: t }
    );

    // 收尾：该需求/该物品下其余 pending 请求全部过期
    await HandoverRequest.update(
      { status: 'expired' },
      {
        where: {
          status: 'pending',
          id: { [Op.ne]: request.id },
          [Op.or]: [{ demandId: request.demandId }, { itemId: request.itemId }],
        },
        transaction: t,
      }
    );
    logger.info({ requestId: id, recordId: record.id }, 'handover accepted');
    return { request: { ...request.toJSON(), status: 'accepted' }, record };
  });
}

// ---- 过期处理：惰性（查询/决策时）+ 定时扫描 ----
async function expireOne(request) {
  return sequelize.transaction(async (t) => {
    const [expired] = await HandoverRequest.update(
      { status: 'expired' },
      { where: { id: request.id, status: 'pending' }, transaction: t }
    );
    if (!expired) return false;
    await rollbackAfterClose(request, t);
    return true;
  });
}

/** 扫描全部超时未处理的请求（启动时 + 每 5 分钟） */
async function sweepExpired() {
  const stale = await HandoverRequest.findAll({
    where: { status: 'pending', expiresAt: { [Op.lt]: new Date() } },
    limit: 200,
  });
  let n = 0;
  for (const r of stale) {
    if (await expireOne(r)) n += 1;
  }
  if (n) logger.info({ count: n }, 'handover requests expired');
  return n;
}

// ---- 交接记录查询 ----
async function listRecords(userId) {
  const rows = await HandoverRecord.findAll({
    where: { [Op.or]: { demanderId: userId, ownerId: userId } },
    order: [['handedAt', 'DESC']],
    limit: 200,
  });
  if (!rows.length) return { total: 0, list: [] };

  const itemIds = [...new Set(rows.map((r) => Number(r.itemId)))];
  const items = await Item.findAll({
    where: { id: { [Op.in]: itemIds } },
    attributes: ['id', 'title', 'images'],
  });
  const itemMap = new Map(items.map((i) => [Number(i.id), i]));

  return {
    total: rows.length,
    list: rows.map((r) => ({
      id: r.id,
      itemId: r.itemId,
      itemTitle: itemMap.get(Number(r.itemId))?.title || null,
      role: String(r.ownerId) === String(userId) ? 'owner' : 'demander',
      location: r.location,
      remark: r.remark,
      handedAt: r.handedAt,
    })),
  };
}

module.exports = { confirm, listRequests, decide, sweepExpired, listRecords, REQUEST_TTL_MS };
