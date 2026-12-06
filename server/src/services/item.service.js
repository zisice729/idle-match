const { Op } = require('sequelize');
const { Item, User } = require('../models');
const { ApiError, CODE } = require('../utils/response');
const { enqueueExtraction } = require('../jobs/extraction.worker');

const PUBLIC_FIELDS = [
  'id', 'userId', 'title', 'description', 'images', 'location',
  'status', 'category', 'scenarios', 'attributes', 'conditionLevel',
  'summary', 'tagStatus', 'createdAt', 'updatedAt',
];

async function create(userId, { title, description, images, location }) {
  const item = await Item.create({
    userId,
    title,
    description,
    images: images && images.length ? images : null,
    location: location || null,
    status: 'pending_extract', // P2: 提取成功/降级后由 worker 置为 on_sale
    tagStatus: 'pending_manual',
  });
  // 异步提取队列（未配置 LLM 时 worker 直接降级上架）
  enqueueExtraction(item.id);
  return item;
}

async function mine(userId, { page, pageSize }) {
  const { rows, count } = await Item.findAndCountAll({
    where: { userId },
    order: [['createdAt', 'DESC']],
    offset: (page - 1) * pageSize,
    limit: pageSize,
  });
  return { total: count, page, pageSize, list: rows };
}

/** 在售物品列表（浏览用，不含已交接/下架） */
async function listOnSale({ page, pageSize, category }) {
  const where = { status: 'on_sale' };
  if (category) where.category = category;
  const { rows, count } = await Item.findAndCountAll({
    where,
    attributes: PUBLIC_FIELDS,
    include: [{ model: User, attributes: ['id', 'nickname'], as: 'owner' }],
    order: [['createdAt', 'DESC']],
    offset: (page - 1) * pageSize,
    limit: pageSize,
  });
  return { total: count, page, pageSize, list: rows };
}

async function detail(id) {
  const item = await Item.findByPk(id, {
    include: [{ model: User, attributes: ['id', 'nickname', 'studentNo'], as: 'owner' }],
  });
  if (!item) throw new ApiError(CODE.NOT_FOUND, '物品不存在');
  return item;
}

async function update(userId, { id, ...fields }) {
  const item = await assertOwner(id, userId);
  const contentChanged = fields.title !== undefined || fields.description !== undefined;
  await item.update(fields);
  if (contentChanged) {
    // 描述变更后需重新提取标签（P2 接入 LLM 后在此触发）
    await item.update({ tagStatus: 'pending_manual' });
    enqueueExtraction(item.id);
  }
  return item;
}

async function changeStatus(userId, { id, action }) {
  const item = await assertOwner(id, userId);
  if (action === 'offline') {
    if (!['on_sale', 'pending_extract'].includes(item.status)) {
      throw new ApiError(CODE.STATE_CONFLICT, `当前状态 ${item.status} 不可下架`);
    }
    await item.update({ status: 'offline' });
  } else {
    if (item.status !== 'offline') {
      throw new ApiError(CODE.STATE_CONFLICT, `当前状态 ${item.status} 不可重新上架`);
    }
    await item.update({ status: 'on_sale' });
  }
  return item;
}

/** 归属校验：不存在/无权时抛错（BIGINT 序列化为字符串，统一按字符串比较） */
async function assertOwner(id, userId) {
  const item = await Item.findByPk(id);
  if (!item) throw new ApiError(CODE.NOT_FOUND, '物品不存在');
  if (String(item.userId) !== String(userId)) throw new ApiError(CODE.FORBIDDEN, '无权操作该物品');
  return item;
}

module.exports = { create, mine, listOnSale, detail, update, changeStatus, assertOwner, PUBLIC_FIELDS };
