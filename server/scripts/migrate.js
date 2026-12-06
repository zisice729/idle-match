/**
 * 迁移执行器：按文件名顺序执行 migrations/*.sql，记录到 schema_migrations 表。
 * 幂等：已执行的迁移跳过。
 * 直接使用 mysql2（multipleStatements）执行整文件 SQL；Sequelize 单查询不支持多语句。
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../src/config');
const logger = require('../src/utils/logger');

async function main() {
  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.name,
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       VARCHAR(128) PRIMARY KEY,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  const [rows] = await conn.query('SELECT name FROM schema_migrations');
  const done = new Set(rows.map((r) => r.name));

  const dir = path.resolve(__dirname, '../migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

  let executed = 0;
  for (const file of files) {
    if (done.has(file)) {
      logger.info({ file }, 'skip (already applied)');
      continue;
    }
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    logger.info({ file }, 'applying migration');
    await conn.query(sql);
    await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    executed += 1;
  }
  logger.info({ executed, total: files.length }, 'migration done');
  await conn.end();
}

main().catch((err) => {
  logger.error({ err: err.message }, 'migration failed');
  process.exit(1);
});
