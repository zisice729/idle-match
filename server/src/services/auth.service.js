const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const config = require('../config');
const { User } = require('../models');
const { ApiError, CODE } = require('../utils/response');
const { assertCampusEmail, verifyCode } = require('./email.service');

function signAccess(user) {
  return jwt.sign(
    { type: 'access', sub: String(user.id), role: user.role, studentNo: user.studentNo },
    config.jwt.secret,
    { expiresIn: config.jwt.accessTtl }
  );
}

function signRefresh(user) {
  return jwt.sign(
    { type: 'refresh', sub: String(user.id) },
    config.jwt.secret,
    { expiresIn: config.jwt.refreshTtl }
  );
}

function toPublic(user) {
  return {
    id: user.id,
    studentNo: user.studentNo,
    email: user.email,
    nickname: user.nickname,
    role: user.role,
    emailVerified: user.emailVerified,
  };
}

async function register({ studentNo, email, code, password, nickname }) {
  assertCampusEmail(email);
  verifyCode(email, code);

  const exists = await User.findOne({
    where: { [Op.or]: [{ studentNo }, { email }] },
  });
  if (exists) {
    const field = exists.studentNo === studentNo ? '学号' : '邮箱';
    throw new ApiError(CODE.CONFLICT, `该${field}已被注册`);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    studentNo,
    email,
    emailVerified: true,
    passwordHash,
    nickname,
  });
  return { user: toPublic(user), accessToken: signAccess(user), refreshToken: signRefresh(user) };
}

async function login(identifier, password) {
  const user = await User.findOne({
    where: { [Op.or]: [{ studentNo: identifier }, { email: identifier }] },
  });
  if (!user) throw new ApiError(CODE.UNAUTHORIZED, '账号或密码错误');

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) throw new ApiError(CODE.UNAUTHORIZED, '账号或密码错误');

  if (user.status === 'banned') throw new ApiError(CODE.FORBIDDEN, '账号已被封禁');

  return { user: toPublic(user), accessToken: signAccess(user), refreshToken: signRefresh(user) };
}

async function refresh(token) {
  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    throw new ApiError(err.name === 'TokenExpiredError' ? CODE.TOKEN_EXPIRED : CODE.UNAUTHORIZED, '刷新凭证无效');
  }
  if (payload.type !== 'refresh') {
    throw new ApiError(CODE.UNAUTHORIZED, '凭证类型错误');
  }
  const user = await User.findByPk(payload.sub);
  if (!user || user.status === 'banned') {
    throw new ApiError(CODE.UNAUTHORIZED, '账号不存在或已被封禁');
  }
  return { user: toPublic(user), accessToken: signAccess(user), refreshToken: signRefresh(user) };
}

async function me(userId) {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(CODE.NOT_FOUND, '用户不存在');
  return toPublic(user);
}

module.exports = { register, login, refresh, me };
