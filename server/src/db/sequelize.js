const { Sequelize } = require('sequelize');
const config = require('../config');
const logger = require('../utils/logger');

const sequelize = new Sequelize(config.db.name, config.db.user, config.db.password, {
  host: config.db.host,
  port: config.db.port,
  dialect: 'mysql',
  logging: (sql) => logger.debug({ sql }, 'sequelize'),
  define: { underscored: true, charset: 'utf8mb4' },
  pool: { max: 10, min: 0, idle: 30000 },
});

let dbState = 'down';

/** 尝试连接数据库，带重试；不满足 strict 模式时失败不抛出 */
async function connectDb({ retries = 5, baseDelayMs = 1000 } = {}) {
  for (let i = 1; i <= retries; i++) {
    try {
      await sequelize.authenticate();
      dbState = 'up';
      logger.info({ host: config.db.host, db: config.db.name }, 'mysql connected');
      return true;
    } catch (err) {
      logger.warn({ attempt: i, err: err.message }, 'mysql connect failed');
      if (i < retries) {
        await new Promise((r) => setTimeout(r, baseDelayMs * i));
      }
    }
  }
  dbState = 'down';
  if (config.db.strict) {
    throw new Error('数据库连接失败（DB_STRICT=true），服务退出');
  }
  logger.error('mysql 不可用，服务以降级模式启动（仅健康检查等非 DB 接口可用）');
  return false;
}

function getDbState() {
  return dbState;
}

module.exports = { sequelize, connectDb, getDbState };
