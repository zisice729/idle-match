const app = require('./app');
const config = require('./config');
const logger = require('./utils/logger');
const { connectDb } = require('./db/sequelize');

async function bootstrap() {
  await connectDb({ retries: 5, baseDelayMs: 1000 });

  app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.env }, `idle-match server listening on :${config.port}`);
  });
}

bootstrap().catch((err) => {
  logger.fatal({ err: err.message }, 'bootstrap failed');
  process.exit(1);
});
