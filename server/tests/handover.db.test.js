/**
 * P4 交接闭环集成测试：确认 → 同意/拒绝/取消 → 记录与状态流转 → 过期扫描。
 * 覆盖：幂等确认、非 Top-5 拒绝、权限校验、状态机回滚、惰性过期。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.LLM_API_KEY = '';

const request = require('supertest');
const app = require('../src/app');
const { sequelize, Item, Demand, HandoverRequest, MatchLog } = require('../src/models');
const handoverService = require('../src/services/handover.service');

const dbUp = sequelize.authenticate().then(() => true).catch(() => false);

const maybe = (name, fn) =>
  test(name, async () => {
    if (!(await dbUp)) return console.log(`  ↷ skip (db down): ${name}`);
    return fn();
  }, 30000);

const stamp = Date.now();
const password = 'Passw0rd123';
let tokenOwner; // A：物品方
let tokenDemander; // B：需求方
let itemId1; // 走 accept 流程
let itemId2; // 走 reject 流程
let itemId3; // 走 cancel 流程
let itemId4; // 走 expire 流程
let demandId1;
let demandId2;
let demandId3;
let demandId4;
let requestId1;
let requestId2;

async function registerAndLogin(suffix, nickname) {
  const stu = `97${suffix}${String(stamp).slice(-5)}`;
  const email = `${stu}@test.edu.cn`;
  const codeRes = await request(app).post('/api/v1/auth/send-code').send({ email });
  const reg = await request(app).post('/api/v1/auth/register').send({
    studentNo: stu, email, code: codeRes.body.data.echoed, password, nickname,
  });
  return reg.body.data.accessToken;
}

async function publishItem(token, title, description) {
  const res = await request(app)
    .post('/api/v1/items/create')
    .set('Authorization', `Bearer ${token}`)
    .send({ title, description });
  expect(res.body.code).toBe(0);
  return res.body.data.id;
}

async function publishDemand(token, content) {
  const res = await request(app)
    .post('/api/v1/demands/create')
    .set('Authorization', `Bearer ${token}`)
    .send({ content });
  expect(res.body.code).toBe(0);
  return res.body.data.id;
}

async function getStatus(model, id) {
  const row = await model.findByPk(id);
  return row.status;
}

maybe('准备双方用户与四件在售物品', async () => {
  tokenOwner = await registerAndLogin('1', '物品方甲');
  tokenDemander = await registerAndLogin('2', '需求方乙');
  itemId1 = await publishItem(tokenOwner, '考研英语真题黄皮书', '考研英语一历年真题解析， writing 部分有少量笔记，整体九成新');
  itemId2 = await publishItem(tokenOwner, '数据结构C语言版教材', '严蔚敏数据结构教材，无笔记无划线');
  itemId3 = await publishItem(tokenOwner, 'CET6级词汇书', '英语六级词汇乱序版，没怎么翻过');
  itemId4 = await publishItem(tokenOwner, '考研政治肖秀荣精讲精练', '肖秀荣精讲精练，今年最新版');
  // 等 worker 降级上架
  await new Promise((r) => setTimeout(r, 800));
});

/** 测试确定性保障：把需求的最新匹配日志 Top-5 覆写为目标物品
 *  （DB 中测试物品累积增多，真实召回的 Top-5 不稳定，confirm 的守卫只认 match_log） */
async function forceTop5(demandId, itemIds) {
  const log = await MatchLog.findOne({ where: { demandId }, order: [['createdAt', 'DESC']] });
  expect(log).toBeTruthy();
  await log.update({
    top5Items: itemIds.map((id, i) => ({ item_id: String(id), score: +(0.9 - i * 0.1).toFixed(2), reason: '测试覆写' })),
  });
}

maybe('发布需求并完成降级匹配（并覆写 Top-5 保证确定性）', async () => {
  demandId1 = await publishDemand(tokenDemander, '想找考研英语真题黄皮书，九成新左右的');
  demandId2 = await publishDemand(tokenDemander, '求一本数据结构C语言版教材');
  demandId3 = await publishDemand(tokenDemander, '需要六级词汇书备考');
  demandId4 = await publishDemand(tokenDemander, '找肖秀荣精讲精练政治资料');
  await forceTop5(demandId1, [itemId1]);
  await forceTop5(demandId2, [itemId2]);
  await forceTop5(demandId3, [itemId3]);
  await forceTop5(demandId4, [itemId4]);
});

maybe('确认交换 -> request pending + 状态流转', async () => {
  const res = await request(app)
    .post('/api/v1/handovers/confirm')
    .set('Authorization', `Bearer ${tokenDemander}`)
    .send({ demandId: demandId1, itemId: itemId1 });
  expect(res.body.code).toBe(0);
  requestId1 = res.body.data.id;
  expect(res.body.data.status).toBe('pending');
  expect(await getStatus(Item, itemId1)).toBe('handover_pending');
  expect(await getStatus(Demand, demandId1)).toBe('awaiting_confirm');
});

maybe('重复确认同一物品 -> 幂等返回同一请求', async () => {
  const res = await request(app)
    .post('/api/v1/handovers/confirm')
    .set('Authorization', `Bearer ${tokenDemander}`)
    .send({ demandId: demandId1, itemId: itemId1 });
  expect(res.body.code).toBe(0);
  expect(Number(res.body.data.id)).toBe(Number(requestId1));
});

maybe('确认不在 Top-5 的物品 -> 1001 拒绝', async () => {
  // 直接造一个不在匹配结果里的在售物品（demandId2 尚无 pending 请求，走到 Top-5 校验）
  const outsideId = await publishItem(tokenOwner, '无关物品测试用', '这个物品与任何需求都无关，用于权限边界测试');
  await new Promise((r) => setTimeout(r, 600));
  const res = await request(app)
    .post('/api/v1/handovers/confirm')
    .set('Authorization', `Bearer ${tokenDemander}`)
    .send({ demandId: demandId2, itemId: outsideId });
  expect(res.status).toBe(400);
  expect(res.body.code).toBe(1001);
});

maybe('物品方 accept 缺 location -> 1001', async () => {
  const res = await request(app)
    .post('/api/v1/handovers/decide')
    .set('Authorization', `Bearer ${tokenOwner}`)
    .send({ id: requestId1, action: 'accept' });
  expect(res.status).toBe(400);
  expect(res.body.code).toBe(1001);
});

maybe('需求方 cancel 无权限 -> 2003（cancel 仅发起方）', async () => {
  // 该请求由 demander 发起，owner 尝试 cancel 应被拒
  const res = await request(app)
    .post('/api/v1/handovers/decide')
    .set('Authorization', `Bearer ${tokenOwner}`)
    .send({ id: requestId1, action: 'cancel' });
  expect(res.status).toBe(403);
  expect(res.body.code).toBe(2003);
});

maybe('accept -> 交接记录 + item handed_over + demand completed', async () => {
  const res = await request(app)
    .post('/api/v1/handovers/decide')
    .set('Authorization', `Bearer ${tokenOwner}`)
    .send({ id: requestId1, action: 'accept', location: '东区图书馆门口', remark: '下午三点' });
  expect(res.body.code).toBe(0);
  expect(res.body.data.request.status).toBe('accepted');
  expect(res.body.data.record.location).toBe('东区图书馆门口');
  expect(await getStatus(Item, itemId1)).toBe('handed_over');
  expect(await getStatus(Demand, demandId1)).toBe('completed');
});

maybe('交接记录双方可见且角色正确', async () => {
  const ownerView = await request(app)
    .post('/api/v1/handovers/records')
    .set('Authorization', `Bearer ${tokenOwner}`)
    .send({});
  expect(ownerView.body.code).toBe(0);
  const ownerRec = ownerView.body.data.list.find((r) => Number(r.itemId) === Number(itemId1));
  expect(ownerRec).toBeTruthy();
  expect(ownerRec.role).toBe('owner');

  const demanderView = await request(app)
    .post('/api/v1/handovers/records')
    .set('Authorization', `Bearer ${tokenDemander}`)
    .send({});
  const demanderRec = demanderView.body.data.list.find((r) => Number(r.itemId) === Number(itemId1));
  expect(demanderRec.role).toBe('demander');
});

maybe('reject -> item 回 on_sale + demand 回 matching', async () => {
  const res = await request(app)
    .post('/api/v1/handovers/confirm')
    .set('Authorization', `Bearer ${tokenDemander}`)
    .send({ demandId: demandId2, itemId: itemId2 });
  expect(res.body.code).toBe(0);
  requestId2 = res.body.data.id;

  const rej = await request(app)
    .post('/api/v1/handovers/decide')
    .set('Authorization', `Bearer ${tokenOwner}`)
    .send({ id: requestId2, action: 'reject' });
  expect(rej.body.code).toBe(0);
  expect(await getStatus(Item, itemId2)).toBe('on_sale');
  expect(await getStatus(Demand, demandId2)).toBe('matching');
  expect(await getStatus(HandoverRequest, requestId2)).toBe('rejected');
});

maybe('cancel -> 同样回滚状态', async () => {
  const res = await request(app)
    .post('/api/v1/handovers/confirm')
    .set('Authorization', `Bearer ${tokenDemander}`)
    .send({ demandId: demandId3, itemId: itemId3 });
  expect(res.body.code).toBe(0);
  const cancel = await request(app)
    .post('/api/v1/handovers/decide')
    .set('Authorization', `Bearer ${tokenDemander}`)
    .send({ id: res.body.data.id, action: 'cancel' });
  expect(cancel.body.code).toBe(0);
  expect(await getStatus(Item, itemId3)).toBe('on_sale');
  expect(await getStatus(Demand, demandId3)).toBe('matching');
});

maybe('过期扫描 -> pending 超时请求 expired + 状态回滚', async () => {
  const res = await request(app)
    .post('/api/v1/handovers/confirm')
    .set('Authorization', `Bearer ${tokenDemander}`)
    .send({ demandId: demandId4, itemId: itemId4 });
  expect(res.body.code).toBe(0);
  const reqId = res.body.data.id;
  // 人为把过期时间改到过去，触发扫描
  await HandoverRequest.update(
    { expiresAt: new Date(Date.now() - 1000) },
    { where: { id: reqId } }
  );
  const n = await handoverService.sweepExpired();
  expect(n).toBeGreaterThanOrEqual(1);
  expect(await getStatus(HandoverRequest, reqId)).toBe('expired');
  expect(await getStatus(Item, itemId4)).toBe('on_sale');
  expect(await getStatus(Demand, demandId4)).toBe('matching');
});

maybe('incoming / outgoing 列表', async () => {
  const out = await request(app)
    .post('/api/v1/handovers/outgoing')
    .set('Authorization', `Bearer ${tokenDemander}`)
    .send({});
  expect(out.body.code).toBe(0);
  expect(out.body.data.list.length).toBeGreaterThanOrEqual(3); // accepted/rejected/expired 各一条

  const inc = await request(app)
    .post('/api/v1/handovers/incoming')
    .set('Authorization', `Bearer ${tokenOwner}`)
    .send({});
  expect(inc.body.code).toBe(0);
  const accepted = inc.body.data.list.find((r) => r.status === 'accepted');
  expect(accepted).toBeTruthy();
  expect(accepted.itemTitle).toBeTruthy();
});
