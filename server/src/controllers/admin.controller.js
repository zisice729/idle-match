const { ok } = require('../utils/response');
const adminService = require('../services/admin.service');

async function tags(req, res) {
  ok(res, await adminService.listTags());
}

async function updateTag(req, res) {
  const result = await adminService.updateTag(req.body);
  ok(res, result, '词典已更新并归一化回写物品标签');
}

async function pendingTags(req, res) {
  ok(res, await adminService.pendingTags(req.body));
}

async function fixTags(req, res) {
  const item = await adminService.fixTags(req.user.id, req.body);
  ok(res, item, '标签已人工修正');
}

async function matchLogs(req, res) {
  ok(res, await adminService.matchLogs(req.body));
}

async function matchStats(req, res) {
  ok(res, await adminService.matchStats(req.body));
}

async function lowQualityList(req, res) {
  ok(res, await adminService.lowQualityList(req.body));
}

async function reviewLowQuality(req, res) {
  ok(res, await adminService.reviewLowQuality(req.body), '复查状态已更新');
}

async function llmLogs(req, res) {
  ok(res, await adminService.llmLogs(req.body));
}

async function llmStats(req, res) {
  ok(res, await adminService.llmStats());
}

async function users(req, res) {
  ok(res, await adminService.listUsers(req.body));
}

async function setUserStatus(req, res) {
  const user = await adminService.setUserStatus(req.user.id, req.body);
  // 不返回 passwordHash 等敏感字段
  ok(res, {
    id: user.id, studentNo: user.studentNo, email: user.email,
    nickname: user.nickname, role: user.role, status: user.status,
  }, '用户状态已更新');
}

module.exports = {
  tags, updateTag, pendingTags, fixTags,
  matchLogs, matchStats, lowQualityList, reviewLowQuality,
  llmLogs, llmStats,
  users, setUserStatus,
};
