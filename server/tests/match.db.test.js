/**
 * 匹配链路集成测试（LLM 关闭走降级路径）：发布物品 → 发布需求 → 匹配结果 → 反馈 → 重新匹配限流。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.LLM_API_KEY = '';

const request = require('supertest');
const app = require('../src/app');
const { sequelize } = require('../src/db/sequelize');

const dbUp = sequelize.authenticate().then(() => true).catch(() => false);

const maybe = (name, fn) =>
  test(name, async () => {
    if (!(await dbUp)) return console.log(`  ↷ skip (db down): ${name}`);
    return fn();
  }, 30000);

const stamp = Date.now();
const stu = `96${String(stamp).slice(-6)}`;
const email = `${stu}@test.edu.cn`;
const password = 'Passw0rd123';
let token;
let demandId;

async function registerAndLogin() {
  const codeRes = await request(app).post('/api/v1/auth/send-code').send({ email });
  const reg = await request(app).post('/api/v1/auth/register').send({
    studentNo: stu, email, code: codeRes.body.data.echoed, password, nickname: '匹配测试用户',
  });
  token = reg.body.data.accessToken;
}

async function publishItem(title, description) {
  const res = await request(app)
    .post('/api/v1/items/create')
    .set('Authorization', `Bearer ${token}`)
    .send({ title, description, location: '测试地点' });
  expect(res.body.code).toBe(0);
  return res.body.data.id;
}

maybe('准备用户与在售物品', async () => {
  await registerAndLogin();
  await publishItem('高等数学第七版上下册', '考研数学教材，同济版，内页干净几乎没笔记');
  await publishItem('小米台灯', '护眼台灯三档亮度');
  await publishItem('蓝牙机械键盘', '红轴87键，用了一个月');
  // 等 worker 降级上架
  await new Promise((r) => setTimeout(r, 800));
});

maybe('发布需求 -> 自动匹配 -> 查询 Top-5', async () => {
  const res = await request(app)
    .post('/api/v1/demands/create')
    .set('Authorization', `Bearer ${token}`)
    .send({ content: '想找一本考研用的高等数学教材，九成新以上，最好没有笔记' });
  expect(res.body.code).toBe(0);
  demandId = res.body.data.id;

  const matches = await request(app)
    .post('/api/v1/demands/matches')
    .set('Authorization', `Bearer ${token}`)
    .send({ id: demandId });
  expect(matches.body.code).toBe(0);
  const data = matches.body.data;
  expect(data.recallCount).toBeGreaterThan(0);
  expect(data.rankDegraded).toBe(true); // LLM 关闭
  expect(Array.isArray(data.results)).toBe(true);
  expect(data.results.length).toBeLessThanOrEqual(5);
  if (data.results[0]) {
    expect(data.results[0].item).toBeTruthy();
    expect(data.results[0].item.title).toBeTruthy();
    expect(data.results[0].reason).toContain('暂不可用');
  }
});

maybe('不相关反馈 -> low_quality_matches 落库', async () => {
  const matches = await request(app)
    .post('/api/v1/demands/matches')
    .set('Authorization', `Bearer ${token}`)
    .send({ id: demandId });
  const first = matches.body.data.results[0];
  if (!first) return console.log('  ↷ skip (no results to feedback)');
  const res = await request(app)
    .post('/api/v1/demands/feedback')
    .set('Authorization', `Bearer ${token}`)
    .send({ id: demandId, itemId: first.itemId, reason: '测试反馈：不相关' });
  expect(res.body.code).toBe(0);

  // 幂等：重复反馈不报错
  const again = await request(app)
    .post('/api/v1/demands/feedback')
    .set('Authorization', `Bearer ${token}`)
    .send({ id: demandId, itemId: first.itemId });
  expect(again.body.code).toBe(0);
});

maybe('重新匹配限流：1 分钟内第二次 -> 3003', async () => {
  const first = await request(app)
    .post('/api/v1/demands/rematch')
    .set('Authorization', `Bearer ${token}`)
    .send({ id: demandId });
  expect(first.body.code).toBe(0);

  const second = await request(app)
    .post('/api/v1/demands/rematch')
    .set('Authorization', `Bearer ${token}`)
    .send({ id: demandId });
  expect(second.status).toBe(429);
  expect(second.body.code).toBe(3003);
});

afterAll(async () => {
  if (await dbUp.catch(() => false)) await sequelize.close();
});
