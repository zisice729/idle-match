const rateLimit = require('express-rate-limit');

/** 全局限流：每 IP 100 次/分钟 */
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.ip,
  message: { code: 3003, msg: '请求过于频繁，请稍后再试' },
});

/** 认证敏感接口：每 IP 10 次/分钟（防爆破） */
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.ip,
  message: { code: 3003, msg: '操作过于频繁，请稍后再试' },
});

module.exports = { generalLimiter, authLimiter };
