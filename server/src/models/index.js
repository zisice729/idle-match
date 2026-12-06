const { DataTypes } = require('sequelize');
const { sequelize } = require('../db/sequelize');

/**
 * 模型集中注册。后续模块（Item/Demand/MatchLog 等）在此追加。
 * 表结构与 migrations/001_init.sql 严格对应。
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

const db = { sequelize, User };

module.exports = db;
