/**
 * P5 管理端集成测试：权限、标签治理闭环（归一化回写）、人工修正、统计、用户管理。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.LLM_API_KEY = '';

const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, Item, TagDictionary } = require('../src/models');

const dbUp = sequelize.authenticate().then(() => true).catch(() => false);

const maybe = (name, fn) =>
  test(name, async () => {
    if (!(await dbUp)) return console.log(`  ↷ skip (db down): ${name}`);
    return fn();
  }, 30000);

const stamp = Date.now();
let adminToken;
let userToken;
let userIdToBan;
let testItemId;
let tempTagId;
// 品类名带时间戳，避免跨次运行撞 tag_dictionary 唯一键
const catOld = `测试品类X${stamp}`;
const catAlias = `测试品类别名${stamp}`;
const catNew = `测试品类Y${stamp}`;

maybe('清理历史遗留测试词典', async () => {
  await TagDictionary.destroy({ where: { canonicalValue: { [require('sequelize').Op.like]: '测试品类%' } } });
});

async function login(identifier, password) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ identifier, password });
  expect(res.body.code).toBe(0);
  return res.body.data.accessToken;
}

async function registerUser(nickname) {
  const stu = `99${String(stamp + nickname.length).slice(-6)}`;
  const email = `${stu}@test.edu.cn`;
  const codeRes = await request(app).post('/api/v1/auth/send-code').send({ email });
  const reg = await request(app).post('/api/v1/auth/register').send({
    studentNo: stu, email, code: codeRes.body.data.echoed, password: 'Passw0rd123', nickname,
  });
  expect(reg.body.code).toBe(0);
  return { token: reg.body.data.accessToken, id: reg.body.data.user.id };
}

maybe('管理员登录 + 权限校验', async () => {
  adminToken = await login('0000000000', 'Admin@123456');
  const { token, id } = await registerUser('普通用户丙');
  userToken = token;
  userIdToBan = id;
});

maybe('非 admin 访问 /admin -> 403；无 token -> 401', async () => {
  const forbidden = await request(app).post('/api/v1/admin/tags').set('Authorization', `Bearer ${userToken}`);
  expect(forbidden.status).toBe(403);
  const unauthorized = await request(app).post('/api/v1/admin/tags');
  expect(unauthorized.status).toBe(401);
});

maybe('词典列表', async () => {
  const res = await request(app)
    .post('/api/v1/admin/tags')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});
  expect(res.body.code).toBe(0);
  expect(Array.isArray(res.body.data)).toBe(true);
  expect(res.body.data.length).toBeGreaterThan(0);
});

maybe('标签治理闭环：规范值变更 -> 物品标签归一化回写', async () => {
  // 造临时词典条目 + 一件使用该类别的物品
  const tempTag = await TagDictionary.create({
    tagType: 'category', canonicalValue: catOld, aliases: [catAlias], source: 'manual',
  });
  tempTagId = tempTag.id;
  testItemId = await Item.create({
    userId: 1, title: '归一化测试物品', description: '用于测试标签归一化回写的临时物品',
    status: 'on_sale', category: catOld, tagStatus: 'extracted',
  }).then((i) => i.id);

  const res = await request(app)
    .post('/api/v1/admin/tags/update')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ id: tempTagId, canonicalValue: catNew });
  expect(res.body.code).toBe(0);
  expect(res.body.data.normalized).toBeGreaterThanOrEqual(1);

  const item = await Item.findByPk(testItemId);
  expect(item.category).toBe(catNew);
  expect(item.tagStatus).toBe('manual_fixed');
});

maybe('人工修正待补标签物品 -> manual_fixed', async () => {
  const item = await Item.create({
    userId: 1, title: '待补标签物品', description: '提取失败进入待人工补充状态的测试物品',
    status: 'on_sale', tagStatus: 'pending_manual',
  });
  const res = await request(app)
    .post('/api/v1/admin/items/fix-tags')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ id: item.id, category: '教材', conditionLevel: '九成新', summary: '人工修正的摘要' });
  expect(res.body.code).toBe(0);
  const after = await Item.findByPk(item.id);
  expect(after.tagStatus).toBe('manual_fixed');
  expect(after.category).toBe('教材');
});

maybe('待人工补标签列表', async () => {
  const res = await request(app)
    .post('/api/v1/admin/items/pending-tags')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ page: 1, pageSize: 10 });
  expect(res.body.code).toBe(0);
  expect(typeof res.body.data.total).toBe('number');
});

maybe('匹配统计与 LLM 统计结构', async () => {
  const ms = await request(app).post('/api/v1/admin/match-stats').set('Authorization', `Bearer ${adminToken}`).send({});
  expect(ms.body.code).toBe(0);
  expect(ms.body.data.match).toHaveProperty('total');
  expect(ms.body.data.items).toHaveProperty('tagPending');
  expect(Array.isArray(ms.body.data.match.recallSource)).toBe(true);

  const ls = await request(app).post('/api/v1/admin/llm-stats').set('Authorization', `Bearer ${adminToken}`).send({});
  expect(ls.body.code).toBe(0);
  expect(Array.isArray(ls.body.data)).toBe(true);
});

maybe('LLM 日志分页', async () => {
  const res = await request(app)
    .post('/api/v1/admin/llm-logs')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ page: 1, pageSize: 5 });
  expect(res.body.code).toBe(0);
  expect(res.body.data.list.length).toBeLessThanOrEqual(5);
});

maybe('匹配日志 degradedOnly 过滤', async () => {
  const res = await request(app)
    .post('/api/v1/admin/match-logs')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ page: 1, pageSize: 5, degradedOnly: true });
  expect(res.body.code).toBe(0);
  for (const row of res.body.data.list) {
    expect(row.rankDegraded).toBe(true);
  }
});

maybe('用户列表 + 封禁/解封 + 不能封管理员', async () => {
  const list = await request(app)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ page: 1, pageSize: 10, keyword: '' });
  expect(list.body.code).toBe(0);

  const ban = await request(app)
    .post('/api/v1/admin/users/status')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ id: userIdToBan, status: 'banned' });
  expect(ban.body.code).toBe(0);
  const banned = await User.findByPk(userIdToBan);
  expect(banned.status).toBe('banned');

  const unban = await request(app)
    .post('/api/v1/admin/users/status')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ id: userIdToBan, status: 'active' });
  expect(unban.body.code).toBe(0);

  // 找一个 admin 账号尝试封禁 -> 403
  const adminUser = await User.findOne({ where: { role: 'admin' } });
  const deny = await request(app)
    .post('/api/v1/admin/users/status')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ id: adminUser.id, status: 'banned' });
  expect(deny.status).toBe(403);
});
