const express = require('express');
const { authLimiter } = require('../middleware/rateLimit');
const { authRequired } = require('../middleware/auth');
const auth = require('../controllers/auth.controller');
const { sendCodeSchema, registerSchema, loginSchema, refreshSchema } = require('../validators/auth');
const wrap = require('../utils/asyncHandler');

const router = express.Router();

// zod 校验中间件：校验失败抛 ZodError，由全局 errorHandler 转成 1001
function validate(schema) {
  return (req, res, next) => {
    req.body = schema.parse(req.body || {});
    next();
  };
}

// 认证敏感接口统一限流
router.use('/send-code', authLimiter);
router.use('/register', authLimiter);
router.use('/login', authLimiter);

router.post('/send-code', validate(sendCodeSchema), wrap(auth.sendCode));
router.post('/register', validate(registerSchema), wrap(auth.register));
router.post('/login', validate(loginSchema), wrap(auth.login));
router.post('/refresh', validate(refreshSchema), wrap(auth.refresh));
router.post('/me', authRequired, wrap(auth.me));

module.exports = router;
