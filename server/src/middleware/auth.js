const jwt = require('jsonwebtoken');
const config = require('../config');
const { ApiError, CODE } = require('../utils/response');

function verify(token) {
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new ApiError(CODE.TOKEN_EXPIRED, '登录已过期，请重新登录');
    }
    throw new ApiError(CODE.UNAUTHORIZED, '无效的登录凭证');
  }
}

/** 强制登录 */
function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return next(new ApiError(CODE.UNAUTHORIZED, '未登录'));
  }
  const payload = verify(header.slice(7));
  if (payload.type !== 'access') {
    return next(new ApiError(CODE.UNAUTHORIZED, '凭证类型错误'));
  }
  req.user = { id: payload.sub, role: payload.role, studentNo: payload.studentNo };
  next();
}

/** 可选登录（有 token 就解析，没有放行） */
function authOptional(req, res, next) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    try {
      const payload = verify(header.slice(7));
      if (payload.type === 'access') {
        req.user = { id: payload.sub, role: payload.role, studentNo: payload.studentNo };
      }
    } catch (_) {
      /* 可选模式下解析失败不拦截 */
    }
  }
  next();
}

/** 仅管理员 */
function adminRequired(req, res, next) {
  authRequired(req, res, (err) => {
    if (err) return next(err);
    if (req.user.role !== 'admin') {
      return next(new ApiError(CODE.FORBIDDEN, '需要管理员权限'));
    }
    next();
  });
}

module.exports = { authRequired, authOptional, adminRequired };
