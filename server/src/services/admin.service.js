/**
 * P5 管理端服务：标签治理闭环、人工修正、日志查询与统计聚合。
 * 标签治理闭环：词典规范值/同义词变更 → 自动归一化回写已提取物品（tag_status=manual_fixed）。
 */
const { Op, fn, col, literal } = require('sequelize');
const {
  sequelize, User, Item, Demand, MatchLog, LlmCallLog, LowQualityMatch, TagDictionary,
} = require('../models');
const { ApiError, CODE } = require('../utils/response');
const logger = require('../utils/logger');

// ---- 标签词典 ----
async function listTags() {
  const rows = await TagDictionary.findAll({ order: [['tagType', 'ASC'], ['id', 'ASC']] });
  return rows;
}

/**
 * 更新词典条目：改规范值/同义词后，把物品表里命中旧值或旧别名的标签归一化为新规范值。
 * 归一化范围：category 列、condition_level 列直接字符串匹配；scenarios/attributes JSON 用 SQL JSON_SEARCH。
 */
async function updateTag({ id, canonicalValue, aliases, mergeIntoId }) {
  const tag = await TagDictionary.findByPk(id);
  if (!tag) throw new ApiError(CODE.NOT_FOUND, '词典条目不存在');

  // mergeIntoId：把当前条目并入另一规范值（同义词迁移 + 删除本条）
  if (mergeIntoId) {
    const target = await TagDictionary.findByPk(mergeIntoId);
    if (!target) throw new ApiError(CODE.NOT_FOUND, '合并目标条目不存在');
    if (Number(target.id) === Number(tag.id)) throw new ApiError(CODE.PARAM_ERROR, '不能合并到自身');
    const oldValues = [tag.canonicalValue, ...(tag.aliases || [])];
    const merged = [...new Set([...(target.aliases || []), ...oldValues])].filter(
      (v) => v !== target.canonicalValue
    );
    const [{ normalized }] = await sequelize.transaction(async (t) => {
      await target.update({ aliases: merged }, { transaction: t });
      await tag.destroy({ transaction: t });
      const n = await normalizeItems(tag.tagType, oldValues, target.canonicalValue, t);
      return [{ normalized: n }];
    });
    logger.info({ from: tag.canonicalValue, into: target.canonicalValue, normalized }, 'tag merged');
    return { target, normalized };
  }

  const oldValues = [tag.canonicalValue, ...(tag.aliases || [])];
  // 新别名 = 传入 aliases（或保留原别名），且不含新规范值本身
  const finalAliases = [...new Set((aliases || tag.aliases || []).filter((a) => a !== canonicalValue))];

  const changed = {};
  if (canonicalValue && canonicalValue !== tag.canonicalValue) changed.canonicalValue = canonicalValue;
  if (aliases) changed.aliases = finalAliases;

  const { normalized } = await sequelize.transaction(async (t) => {
    await tag.update(changed, { transaction: t });
    const target = changed.canonicalValue || tag.canonicalValue;
    // 旧值集合 = 原规范值 + 原别名；全部归一化到新规范值
    return { normalized: await normalizeItems(tag.tagType, oldValues, target, t) };
  });
  logger.info({ id, canonicalValue, normalized }, 'tag updated & normalized');
  return { tag, normalized };
}

/** 把物品表中命中 oldValues 的标签批量归一化为 canonical（按 tagType 决定列） */
async function normalizeItems(tagType, oldValues, canonical, t) {
  const values = [...new Set(oldValues.filter((v) => v && v !== canonical))];
  if (!values.length) return 0;
  let normalized = 0;

  if (tagType === 'category') {
    [normalized] = await Item.update(
      { category: canonical, tagStatus: 'manual_fixed' },
      { where: { category: { [Op.in]: values } }, transaction: t, fields: ['category', 'tagStatus'] }
    );
  } else if (tagType === 'condition') {
    [normalized] = await Item.update(
      { conditionLevel: canonical, tagStatus: 'manual_fixed' },
      { where: { conditionLevel: { [Op.in]: values } }, transaction: t, fields: ['conditionLevel', 'tagStatus'] }
    );
  } else {
    // scenarios(JSON数组) / attributes(JSON对象值)：逐条扫描 + JS 端改写（数据量小，够用）
    const field = tagType === 'scenario' ? 'scenarios' : 'attributes';
    const items = await Item.findAll({
      where: { [field]: { [Op.ne]: null } },
      transaction: t,
    });
    for (const item of items) {
      const data = item[field];
      if (tagType === 'scenario') {
        if (!Array.isArray(data)) continue;
        const mapped = data.map((v) => (values.includes(v) ? canonical : v));
        if (JSON.stringify(mapped) !== JSON.stringify(data)) {
          await item.update({ scenarios: mapped, tagStatus: 'manual_fixed' }, { transaction: t });
          normalized += 1;
        }
      } else {
        let changed = false;
        const mapped = {};
        for (const [k, v] of Object.entries(data || {})) {
          if (values.includes(v)) { mapped[k] = canonical; changed = true; }
          else mapped[k] = v;
        }
        if (changed) {
          await item.update({ attributes: mapped, tagStatus: 'manual_fixed' }, { transaction: t });
          normalized += 1;
        }
      }
    }
  }
  return normalized;
}

// ---- 待人工补标签 + 人工修正 ----
async function pendingTags({ page, pageSize }) {
  const { rows, count } = await Item.findAndCountAll({
    where: { tagStatus: 'pending_manual', status: { [Op.ne]: 'pending_extract' } },
    attributes: ['id', 'title', 'description', 'category', 'scenarios', 'attributes', 'conditionLevel', 'summary', 'status', 'createdAt'],
    order: [['createdAt', 'ASC']],
    offset: (page - 1) * pageSize,
    limit: pageSize,
  });
  return { total: count, page, pageSize, list: rows };
}

async function fixTags(adminId, { id, category, conditionLevel, scenarios, attributes, summary }) {
  const item = await Item.findByPk(id);
  if (!item) throw new ApiError(CODE.NOT_FOUND, '物品不存在');
  const fields = {};
  if (category !== undefined) fields.category = category;
  if (conditionLevel !== undefined) fields.conditionLevel = conditionLevel;
  if (scenarios !== undefined) fields.scenarios = scenarios;
  if (attributes !== undefined) fields.attributes = attributes;
  if (summary !== undefined) fields.summary = summary;
  if (!Object.keys(fields).length) throw new ApiError(CODE.PARAM_ERROR, '没有需要修正的字段');
  fields.tagStatus = 'manual_fixed';
  await item.update(fields);
  logger.info({ itemId: id, adminId, fields: Object.keys(fields) }, 'tags manually fixed');
  return item;
}

// ---- 匹配日志与统计 ----
async function matchLogs({ page, pageSize, degradedOnly }) {
  const where = {};
  if (degradedOnly === true) where.rankDegraded = true;
  const { rows, count } = await MatchLog.findAndCountAll({
    where,
    order: [['createdAt', 'DESC']],
    offset: (page - 1) * pageSize,
    limit: pageSize,
  });
  return { total: count, page, pageSize, list: rows };
}

/** 统计的时间下界：days 天内；不传则全量 */
function sinceClause(days) {
  if (!days) return undefined;
  return new Date(Date.now() - days * 24 * 3600 * 1000);
}

async function matchStats({ days } = {}) {
  const since = sinceClause(days);
  const matchWhere = since ? { createdAt: { [Op.gte]: since } } : {};
  const [totals] = await MatchLog.findAll({
    attributes: [
      [fn('COUNT', col('id')), 'total'],
      [fn('SUM', literal('rank_degraded')), 'degraded'],
      [fn('SUM', literal('clicked')), 'clicked'],
      [fn('COUNT', col('confirmed_item_id')), 'confirmed'],
      [fn('AVG', col('recall_cost_ms')), 'avgRecallMs'],
      [fn('AVG', col('rank_cost_ms')), 'avgRankMs'],
    ],
    where: matchWhere,
    raw: true,
  });
  const recallSource = await MatchLog.findAll({
    attributes: ['recallSource', [fn('COUNT', col('id')), 'count']],
    where: matchWhere,
    group: ['recallSource'],
    raw: true,
  });
  const [lowQ] = await LowQualityMatch.findAll({
    attributes: [[fn('COUNT', col('id')), 'count']],
    raw: true,
  });
  const [demandTotals] = await Demand.findAll({
    attributes: [
      [fn('COUNT', col('id')), 'total'],
      [fn('SUM', literal("status='completed'")), 'completed'],
    ],
    raw: true,
  });
  const [itemTotals] = await Item.findAll({
    attributes: [
      [fn('COUNT', col('id')), 'total'],
      [fn('SUM', literal("status='on_sale'")), 'onSale'],
      [fn('SUM', literal("status='handed_over'")), 'handedOver'],
      [fn('SUM', literal("tag_status='extracted'")), 'tagExtracted'],
      [fn('SUM', literal("tag_status='manual_fixed'")), 'tagFixed'],
      [fn('SUM', literal("tag_status='pending_manual'")), 'tagPending'],
    ],
    raw: true,
  });
  return {
    match: {
      total: Number(totals.total || 0),
      degraded: Number(totals.degraded || 0),
      clicked: Number(totals.clicked || 0),
      confirmed: Number(totals.confirmed || 0),
      avgRecallMs: Math.round(Number(totals.avgRecallMs || 0)),
      avgRankMs: Math.round(Number(totals.avgRankMs || 0)),
      recallSource: recallSource.map((r) => ({ source: r.recallSource, count: Number(r.count) })),
      lowQuality: Number(lowQ.count || 0),
      days: days || 'all',
    },
    demands: {
      total: Number(demandTotals.total || 0),
      completed: Number(demandTotals.completed || 0),
    },
    items: {
      total: Number(itemTotals.total || 0),
      onSale: Number(itemTotals.onSale || 0),
      handedOver: Number(itemTotals.handedOver || 0),
      tagExtracted: Number(itemTotals.tagExtracted || 0),
      tagFixed: Number(itemTotals.tagFixed || 0),
      tagPending: Number(itemTotals.tagPending || 0),
    },
  };
}

// ---- LLM 调用日志 ----
async function llmLogs({ page, pageSize, scene }) {
  const where = {};
  if (scene) where.scene = scene;
  const { rows, count } = await LlmCallLog.findAndCountAll({
    where,
    order: [['createdAt', 'DESC']],
    offset: (page - 1) * pageSize,
    limit: pageSize,
  });
  return { total: count, page, pageSize, list: rows };
}

async function llmStats() {
  const rows = await LlmCallLog.findAll({
    attributes: [
      'scene',
      [fn('COUNT', col('id')), 'total'],
      [fn('SUM', literal('success')), 'success'],
      [fn('SUM', literal('degraded')), 'degraded'],
      [fn('AVG', col('cost_ms')), 'avgCostMs'],
      [fn('SUM', col('input_tokens')), 'inputTokens'],
      [fn('SUM', col('output_tokens')), 'outputTokens'],
    ],
    group: ['scene'],
    raw: true,
  });
  return rows.map((r) => ({
    scene: r.scene,
    total: Number(r.total || 0),
    success: Number(r.success || 0),
    degraded: Number(r.degraded || 0),
    avgCostMs: Math.round(Number(r.avgCostMs || 0)),
    inputTokens: Number(r.inputTokens || 0),
    outputTokens: Number(r.outputTokens || 0),
  }));
}

// ---- 低质量匹配记录（用户点"不相关"产生的需求-物品对，供人工复查） ----
async function lowQualityList({ page, pageSize }) {
  const { rows, count } = await LowQualityMatch.findAndCountAll({
    order: [['createdAt', 'DESC']],
    offset: (page - 1) * pageSize,
    limit: pageSize,
  });
  // 补充需求内容与物品标题，便于人工判断
  const demandIds = [...new Set(rows.map((r) => Number(r.demandId)))];
  const itemIds = [...new Set(rows.map((r) => Number(r.itemId)))];
  const demands = demandIds.length
    ? await Demand.findAll({ where: { id: { [Op.in]: demandIds } }, attributes: ['id', 'content'] })
    : [];
  const items = itemIds.length
    ? await Item.findAll({ where: { id: { [Op.in]: itemIds } }, attributes: ['id', 'title'] })
    : [];
  const demandMap = new Map(demands.map((d) => [Number(d.id), d.content]));
  const itemMap = new Map(items.map((i) => [Number(i.id), i.title]));
  return {
    total: count, page, pageSize,
    list: rows.map((r) => ({
      ...r.toJSON(),
      demandContent: demandMap.get(Number(r.demandId)) || '(已删除)',
      itemTitle: itemMap.get(Number(r.itemId)) || '(已删除)',
    })),
  };
}

/** 标记已复查 / 取消复查 */
async function reviewLowQuality({ id, reviewed }) {
  const row = await LowQualityMatch.findByPk(id);
  if (!row) throw new ApiError(CODE.NOT_FOUND, '记录不存在');
  await row.update({ reviewed: !!reviewed });
  return row;
}

// ---- 用户管理 ----
async function listUsers({ page, pageSize, keyword }) {
  const where = {};
  if (keyword) {
    where[Op.or] = [
      { studentNo: { [Op.like]: `%${keyword}%` } },
      { nickname: { [Op.like]: `%${keyword}%` } },
      { email: { [Op.like]: `%${keyword}%` } },
    ];
  }
  const { rows, count } = await User.findAndCountAll({
    where,
    attributes: ['id', 'studentNo', 'email', 'nickname', 'role', 'status', 'createdAt'],
    order: [['createdAt', 'DESC']],
    offset: (page - 1) * pageSize,
    limit: pageSize,
  });
  return { total: count, page, pageSize, list: rows };
}

async function setUserStatus(adminId, { id, status }) {
  const user = await User.findByPk(id);
  if (!user) throw new ApiError(CODE.NOT_FOUND, '用户不存在');
  if (user.role === 'admin') throw new ApiError(CODE.FORBIDDEN, '不能封禁管理员账号');
  await user.update({ status });
  logger.info({ targetUser: id, status, adminId }, 'user status changed');
  return user;
}

module.exports = {
  listTags, updateTag,
  pendingTags, fixTags,
  matchLogs, matchStats,
  lowQualityList, reviewLowQuality,
  llmLogs, llmStats,
  listUsers, setUserStatus,
};
