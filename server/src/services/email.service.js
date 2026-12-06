/**
 * 邮箱验证码服务（内存存储，TTL 10 分钟，60 秒发送间隔）。
 * 毕设规模够用；生产化可换 Redis。
 * 非生产环境将验证码回显在响应中，便于自测与答辩演示（生产自动关闭）。
 */
const config = require('../config');
const logger = require('../utils/logger');
const { ApiError, CODE } = require('../utils/response');

const TTL_MS = 10 * 60 * 1000;
const RESEND_INTERVAL_MS = 60 * 1000;

const store = new Map(); // email -> { code, expiresAt, lastSentAt }

function issueCode(email) {
  const now = Date.now();
  const rec = store.get(email);
  if (rec && now - rec.lastSentAt < RESEND_INTERVAL_MS) {
    throw new ApiError(CODE.RATE_LIMITED, '验证码发送过于频繁，请 1 分钟后再试');
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  store.set(email, { code, expiresAt: now + TTL_MS, lastSentAt: now });

  // TODO: 接入真实邮件通道（nodemailer / SMTP），此处仅记录
  logger.info({ email, code }, 'email code issued (dev console)');

  return { echoed: config.env !== 'production' ? code : undefined };
}

function verifyCode(email, code) {
  const rec = store.get(email);
  if (!rec || Date.now() > rec.expiresAt || rec.code !== code) {
    throw new ApiError(CODE.PARAM_ERROR, '验证码错误或已过期');
  }
  store.delete(email); // 一次性
}

function assertCampusEmail(email) {
  const suffix = config.campusEmailSuffix;
  if (suffix && !email.toLowerCase().endsWith(suffix)) {
    throw new ApiError(CODE.PARAM_ERROR, `仅支持校园邮箱（以 ${suffix} 结尾）`);
  }
}

setInterval(() => {
  const now = Date.now();
  for (const [email, rec] of store) {
    if (now > rec.expiresAt) store.delete(email);
  }
}, 60 * 1000).unref();

module.exports = { issueCode, verifyCode, assertCampusEmail };
