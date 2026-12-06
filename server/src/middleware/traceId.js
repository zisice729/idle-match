const { randomUUID } = require('crypto');
const logger = require('../utils/logger');

/** 每个请求分配 traceId，贯通整条调用链（含 LLM 调用日志） */
function traceId(req, res, next) {
  req.traceId = req.headers['x-trace-id'] || randomUUID().slice(0, 8);
  res.setHeader('X-Trace-Id', req.traceId);
  req.log = logger.child({ traceId: req.traceId });
  const start = Date.now();
  res.on('finish', () => {
    req.log.info(
      { method: req.method, path: req.originalUrl, status: res.statusCode, ms: Date.now() - start },
      'http'
    );
  });
  next();
}

module.exports = traceId;
