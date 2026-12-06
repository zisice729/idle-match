const app = require('./app');
const config = require('./config');
const logger = require('./utils/logger');
const { connectDb } = require('./db/sequelize');

async function bootstrap() {
  const dbOk = await connectDb({ retries: 5, baseDelayMs: 1000 });
  if (dbOk) {
    const { recoverStuck } = require('./jobs/extraction.worker');
    recoverStuck().catch((err) => logger.warn({ err: err.message }, 'recover stuck failed'));

    // 交接请求 48h 过期扫描：启动时一次 + 每 5 分钟
    const handoverService = require('./services/handover.service');
    handoverService.sweepExpired().catch((err) => logger.warn({ err: err.message }, 'sweep handover failed'));
    const sweepTimer = setInterval(
      () => handoverService.sweepExpired().catch((err) => logger.warn({ err: err.message }, 'sweep handover failed')),
      5 * 60 * 1000
    );
    sweepTimer.unref();
  }

  app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.env }, `idle-match server listening on :${config.port}`);
  });
}

bootstrap().catch((err) => {
  logger.fatal({ err: err.message }, 'bootstrap failed');
  process.exit(1);
});
