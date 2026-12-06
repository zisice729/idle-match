const { ok } = require('../utils/response');
const handoverService = require('../services/handover.service');

/** 需求方确认交换：{ demandId, itemId } */
async function confirm(req, res) {
  const request = await handoverService.confirm(req.user.id, req.body);
  ok(res, request, '已发起交接请求，等待物品方确认（48 小时内有效）');
}

/** 我发起的请求 */
async function outgoing(req, res) {
  const data = await handoverService.listRequests(req.user.id, 'outgoing');
  ok(res, data);
}

/** 我收到的请求（物品方视角） */
async function incoming(req, res) {
  const data = await handoverService.listRequests(req.user.id, 'incoming');
  ok(res, data);
}

/** 处理请求：{ id, action: accept|reject|cancel, location?, remark? } */
async function decide(req, res) {
  const result = await handoverService.decide(req.user.id, req.body);
  const msg = { accept: '交接完成，记录已生成', reject: '已拒绝该请求', cancel: '已取消该请求' }[req.body.action];
  ok(res, result, msg);
}

/** 我的交接记录 */
async function records(req, res) {
  const data = await handoverService.listRecords(req.user.id);
  ok(res, data);
}

module.exports = { confirm, outgoing, incoming, decide, records };
