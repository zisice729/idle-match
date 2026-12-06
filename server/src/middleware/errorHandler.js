const config = require('../config');
const logger = require('../utils/logger');
const { ApiError, CODE } = require('../utils/response');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.httpStatus).json({ code: err.code, msg: err.message });
  }

  if (err.name === 'ZodError') {
    const msg = err.issues?.[0]
      ? `${err.issues[0].path.join('.') || 'body'}: ${err.issues[0].message}`
      : '参数校验失败';
    return res.status(400).json({ code: CODE.PARAM_ERROR, msg });
  }

  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({ code: CODE.CONFLICT, msg: '数据已存在' });
  }
  if (err.name === 'SequelizeValidationError') {
    return res.status(400).json({ code: CODE.PARAM_ERROR, msg: err.errors?.[0]?.message || '数据校验失败' });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ code: CODE.PARAM_ERROR, msg: '请求体过大' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ code: CODE.PARAM_ERROR, msg: 'JSON 格式错误' });
  }

  req.log?.error({ err: err.stack || err.message }, 'unhandled error');
  const expose = config.env !== 'production';
  return res.status(500).json({
    code: CODE.INTERNAL,
    msg: expose ? err.message : '服务器内部错误',
  });
}

module.exports = errorHandler;
