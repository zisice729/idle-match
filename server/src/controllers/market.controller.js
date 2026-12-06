const { ok } = require('../utils/response');
const itemService = require('../services/item.service');
const demandService = require('../services/demand.service');
const { uploadDir } = require('../services/upload.service');

async function createItem(req, res) {
  const item = await itemService.create(req.user.id, req.body);
  ok(res, item, '发布成功');
}

async function myItems(req, res) {
  const data = await itemService.mine(req.user.id, req.body);
  ok(res, data);
}

async function listItems(req, res) {
  const data = await itemService.listOnSale(req.body);
  ok(res, data);
}

async function itemDetail(req, res) {
  const item = await itemService.detail(req.body.id);
  ok(res, item);
}

async function updateItem(req, res) {
  const item = await itemService.update(req.user.id, req.body);
  ok(res, item, '更新成功');
}

async function changeItemStatus(req, res) {
  const item = await itemService.changeStatus(req.user.id, req.body);
  ok(res, item, '状态已更新');
}

async function uploadedImage(req, res) {
  if (!req.file) {
    return res.status(400).json({ code: 1001, msg: '请上传文件字段 file' });
  }
  // 返回可访问的相对 URL（nginx / express.static 都挂 /uploads）
  const url = `/uploads/${req.file.filename}`;
  ok(res, { url, size: req.file.size }, '上传成功');
}

async function createDemand(req, res) {
  const demand = await demandService.create(req.user.id, req.body.content);
  ok(res, demand, '需求发布成功，匹配中');
}

async function myDemands(req, res) {
  const data = await demandService.mine(req.user.id, req.body);
  ok(res, data);
}

async function demandDetail(req, res) {
  const demand = await demandService.detail(req.user.id, req.body.id);
  ok(res, demand);
}

async function demandMatches(req, res) {
  const data = await demandService.getMatches(req.user.id, req.body.id);
  ok(res, data);
}

async function demandFeedback(req, res) {
  const { id, itemId, score, reason } = req.body;
  const rec = await demandService.feedback(req.user.id, { demandId: id, itemId, score, reason });
  ok(res, rec, '已记录反馈');
}

async function demandRematch(req, res) {
  const log = await demandService.rematch(req.user.id, req.body.id);
  ok(res, { matchLogId: log.id, recallCount: log.recallCount }, '重新匹配完成');
}

module.exports = {
  createItem, myItems, listItems, itemDetail, updateItem, changeItemStatus, uploadedImage,
  createDemand, myDemands, demandDetail, demandMatches, demandFeedback, demandRematch,
};
