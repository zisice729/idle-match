const { DataTypes } = require('sequelize');
const { sequelize } = require('../db/sequelize');

/**
 * 模型集中注册。表结构与 migrations/001_init.sql 严格对应。
 */

const User = sequelize.define(
  'User',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    studentNo: { type: DataTypes.STRING(32), allowNull: false, unique: true },
    email: { type: DataTypes.STRING(128), allowNull: false, unique: true },
    emailVerified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    passwordHash: { type: DataTypes.STRING(100), allowNull: false },
    nickname: { type: DataTypes.STRING(64), allowNull: false },
    role: { type: DataTypes.ENUM('user', 'admin'), allowNull: false, defaultValue: 'user' },
    status: { type: DataTypes.ENUM('active', 'banned'), allowNull: false, defaultValue: 'active' },
  },
  { tableName: 'users' }
);

const Item = sequelize.define(
  'Item',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    title: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false },
    images: { type: DataTypes.JSON, allowNull: true },
    location: { type: DataTypes.STRING(128), allowNull: true },
    status: {
      type: DataTypes.ENUM('pending_extract', 'on_sale', 'handover_pending', 'handed_over', 'offline'),
      allowNull: false,
      defaultValue: 'pending_extract',
    },
    category: { type: DataTypes.STRING(32), allowNull: true },
    scenarios: { type: DataTypes.JSON, allowNull: true },
    attributes: { type: DataTypes.JSON, allowNull: true },
    conditionLevel: {
      type: DataTypes.ENUM('全新', '九成新', '八成新及以下', '需维修'),
      allowNull: true,
      field: 'condition_level',
    },
    summary: { type: DataTypes.STRING(200), allowNull: true },
    embedding: { type: DataTypes.JSON, allowNull: true },
    tagStatus: {
      type: DataTypes.ENUM('extracted', 'pending_manual', 'manual_fixed'),
      allowNull: false,
      defaultValue: 'pending_manual',
      field: 'tag_status',
    },
  },
  { tableName: 'items' }
);

const Demand = sequelize.define(
  'Demand',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    content: { type: DataTypes.TEXT, allowNull: false },
    status: {
      type: DataTypes.ENUM('matching', 'awaiting_confirm', 'completed', 'closed'),
      allowNull: false,
      defaultValue: 'matching',
    },
    embedding: { type: DataTypes.JSON, allowNull: true },
  },
  { tableName: 'demands' }
);

const LlmCallLog = sequelize.define(
  'LlmCallLog',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    scene: { type: DataTypes.ENUM('extraction', 'ranking', 'embedding'), allowNull: false },
    model: { type: DataTypes.STRING(64), allowNull: false },
    promptVersion: { type: DataTypes.STRING(16), allowNull: false, field: 'prompt_version' },
    inputTokens: { type: DataTypes.INTEGER, allowNull: true, field: 'input_tokens' },
    outputTokens: { type: DataTypes.INTEGER, allowNull: true, field: 'output_tokens' },
    costMs: { type: DataTypes.INTEGER, allowNull: false, field: 'cost_ms' },
    success: { type: DataTypes.BOOLEAN, allowNull: false },
    attempt: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
    degraded: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'degraded' },
    errorType: { type: DataTypes.STRING(64), allowNull: true, field: 'error_type' },
    refId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'ref_id' },
  },
  { tableName: 'llm_call_logs', updatedAt: false }
);

const MatchLog = sequelize.define(
  'MatchLog',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    demandId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'demand_id' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'user_id' },
    recallCount: { type: DataTypes.INTEGER, allowNull: false, field: 'recall_count' },
    recallSource: {
      type: DataTypes.ENUM('hybrid', 'keyword_only', 'vector_only', 'fallback'),
      allowNull: false,
      field: 'recall_source',
    },
    recallCostMs: { type: DataTypes.INTEGER, allowNull: true, field: 'recall_cost_ms' },
    rankCount: { type: DataTypes.INTEGER, allowNull: true, field: 'rank_count' },
    rankDegraded: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'rank_degraded' },
    rankCostMs: { type: DataTypes.INTEGER, allowNull: true, field: 'rank_cost_ms' },
    llmModel: { type: DataTypes.STRING(64), allowNull: true, field: 'llm_model' },
    promptVersion: { type: DataTypes.STRING(16), allowNull: true, field: 'prompt_version' },
    top5Items: { type: DataTypes.JSON, allowNull: true, field: 'top5_items' },
    confirmedItemId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, field: 'confirmed_item_id' },
    clicked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  { tableName: 'match_logs', updatedAt: false }
);

const LowQualityMatch = sequelize.define(
  'LowQualityMatch',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    demandId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'demand_id' },
    itemId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'item_id' },
    score: { type: DataTypes.FLOAT, allowNull: true },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    reviewed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'reviewed' },
  },
  { tableName: 'low_quality_matches', updatedAt: false }
);

const HandoverRequest = sequelize.define(
  'HandoverRequest',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    demandId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'demand_id' },
    itemId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'item_id' },
    requesterId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'requester_id' },
    ownerId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'owner_id' },
    status: {
      type: DataTypes.ENUM('pending', 'accepted', 'rejected', 'expired'),
      allowNull: false,
      defaultValue: 'pending',
    },
    expiresAt: { type: DataTypes.DATE, allowNull: false, field: 'expires_at' },
  },
  { tableName: 'handover_requests', updatedAt: false }
);

const HandoverRecord = sequelize.define(
  'HandoverRecord',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    requestId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'request_id' },
    itemId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'item_id' },
    demanderId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'demander_id' },
    ownerId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'owner_id' },
    location: { type: DataTypes.STRING(128), allowNull: false },
    handedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'handed_at' },
    remark: { type: DataTypes.STRING(255), allowNull: true },
  },
  { tableName: 'handover_records', createdAt: false, updatedAt: false }
);

const TagDictionary = sequelize.define(
  'TagDictionary',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    tagType: {
      type: DataTypes.ENUM('category', 'condition', 'scenario', 'attribute_key', 'attribute_value'),
      allowNull: false,
      field: 'tag_type',
    },
    canonicalValue: { type: DataTypes.STRING(64), allowNull: false, field: 'canonical_value' },
    aliases: { type: DataTypes.JSON, allowNull: true },
    source: { type: DataTypes.ENUM('llm', 'manual'), allowNull: false, defaultValue: 'manual' },
    hitCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0, field: 'hit_count' },
  },
  { tableName: 'tag_dictionary', updatedAt: false }
);

const db = {
  sequelize, User, Item, Demand, LlmCallLog, MatchLog, LowQualityMatch,
  HandoverRequest, HandoverRecord, TagDictionary,
};

// 关联
User.hasMany(Item, { foreignKey: 'userId' });
Item.belongsTo(User, { foreignKey: 'userId', as: 'owner' });
User.hasMany(Demand, { foreignKey: 'userId' });
Demand.belongsTo(User, { foreignKey: 'userId', as: 'owner' });

module.exports = db;
