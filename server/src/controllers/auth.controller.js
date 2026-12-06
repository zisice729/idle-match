const authService = require('../services/auth.service');
const emailService = require('../services/email.service');
const { ok } = require('../utils/response');

async function sendCode(req, res) {
  const { email } = req.body;
  emailService.assertCampusEmail(email);
  const result = emailService.issueCode(email);
  ok(res, result, '验证码已发送至校园邮箱');
}

async function register(req, res) {
  const result = await authService.register(req.body);
  ok(res, result, '注册成功');
}

async function login(req, res) {
  const result = await authService.login(req.body.identifier, req.body.password);
  ok(res, result, '登录成功');
}

async function refresh(req, res) {
  const result = await authService.refresh(req.body.refreshToken);
  ok(res, result);
}

async function me(req, res) {
  const user = await authService.me(req.user.id);
  ok(res, user);
}

module.exports = { sendCode, register, login, refresh, me };
