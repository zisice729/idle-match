/**
 * 统一响应格式与业务错误码
 * 成功: { code: 0, msg: "ok", data }
 * 失败: { code: <业务码>, msg: "..." , traceId }
 */

const CODE = {
  OK: 0,
  // 1xxx 参数
  PARAM_ERROR: 1001,
  // 2xxx 认证/权限
  UNAUTHORIZED: 2001,
  TOKEN_EXPIRED: 2002,
  FORBIDDEN: 2003,
  // 3xxx 业务
  NOT_FOUND: 3001,
  CONFLICT: 3002,
  RATE_LIMITED: 3003,
  STATE_CONFLICT: 3004,
  // 5xxx 服务端/上游
  INTERNAL: 5000,
  UPSTREAM_ERROR: 5001,
  DEGRADED: 5002,
};

const HTTP_STATUS = {
  [CODE.PARAM_ERROR]: 400,
  [CODE.UNAUTHORIZED]: 401,
  [CODE.TOKEN_EXPIRED]: 401,
  [CODE.FORBIDDEN]: 403,
  [CODE.NOT_FOUND]: 404,
  [CODE.CONFLICT]: 409,
  [CODE.RATE_LIMITED]: 429,
  [CODE.STATE_CONFLICT]: 409,
  [CODE.INTERNAL]: 500,
  [CODE.UPSTREAM_ERROR]: 502,
  [CODE.DEGRADED]: 200,
};

class ApiError extends Error {
  constructor(code, msg, httpStatus) {
    super(msg);
    this.name = 'ApiError';
    this.code = code;
    this.httpStatus = httpStatus || HTTP_STATUS[code] || 500;
  }
}

function ok(res, data = null, msg = 'ok') {
  return res.json({ code: CODE.OK, msg, data });
}

function fail(res, code, msg, httpStatus) {
  return res.status(httpStatus || HTTP_STATUS[code] || 500).json({ code, msg });
}

module.exports = { CODE, ApiError, ok, fail };
