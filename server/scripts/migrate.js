/**
 * 迁移执行器：按文件名顺序执行 migrations/*.sql，记录到 schema_migrations 表。
 * 幂等：已执行的迁移跳过。
 */
const fs = require('fs');
const path = require('path');
const { sequelize } = require('../src/db/sequelize');
const logger = require('../src/utils/logger');

async function ensureMigrationsTable() {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       VARCHAR(128) PRIMARY KEY,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

async function appliedNames() {
  const [rows] = await sequelize.query('SELECT name FROM schema_migrations');
  return new Set(rows.map((r) => r.name));
}

async function run() {
  await ensureMigrationsTable();
  const done = await appliedNames();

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
    await sequelize.query(sql);
    await sequelize.query('INSERT INTO schema_migrations (name) VALUES (?)', {
      replacements: [file],
    });
    executed += 1;
  }
  logger.info({ executed, total: files.length }, 'migration done');
  await sequelize.close();
}

run().catch((err) => {
  logger.error({ err: err.message }, 'migration failed');
  process.exit(1);
});
