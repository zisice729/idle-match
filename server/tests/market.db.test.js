/**
 * 物品/需求模块集成测试（依赖 MySQL，DB down 自动跳过）。
 * 验证：发布→（worker 降级）上架→列表→详情→编辑→上下架、需求发布、归属校验。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
// 集成测试屏蔽真实 LLM 调用（worker 走降级路径），live 用例在 llm.live.test.js
process.env.LLM_API_KEY = '';

const request = require('supertest');
const app = require('../src/app');
const { sequelize } = require('../src/db/sequelize');

const dbUp = sequelize.authenticate().then(() => true).catch(() => false);

const maybe = (name, fn) =>
  test(name, async () => {
    if (!(await dbUp)) return console.log(`  ↷ skip (db down): ${name}`);
    return fn();
  }, 20000);

const stamp = Date.now();
const stu = `98${String(stamp).slice(-6)}`;
const email = `${stu}@test.edu.cn`;
const password = 'Passw0rd123';

let token;
let itemId;
let demandId;

async function registerAndLogin() {
  const codeRes = await request(app).post('/api/v1/auth/send-code').send({ email });
  const code = codeRes.body.data.echoed;
  const reg = await request(app).post('/api/v1/auth/register').send({
    studentNo: stu, email, code, password, nickname: '物品测试用户',
  });
  token = reg.body.data.accessToken;
}

maybe('用户注册并登录', async () => {
  await registerAndLogin();
  expect(token).toBeTruthy();
});

maybe('发布物品 -> worker 降级自动上架', async () => {
  const res = await request(app)
    .post('/api/v1/items/create')
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: '高等数学第七版上下册',
      description: '几乎没用过的考研数学教材，内页无笔记，轻微使用痕迹',
      location: '东区图书馆门口',
    });
  expect(res.body.code).toBe(0);
  itemId = res.body.data.id;
  expect(res.body.data.status).toBe('pending_extract');

  // 等 worker（未配 LLM 降级直接上架）
  await new Promise((r) => setTimeout(r, 500));
  const detail = await request(app)
    .post('/api/v1/items/detail')
    .send({ id: itemId });
  expect(detail.body.data.status).toBe('on_sale');
  expect(detail.body.data.tagStatus).toBe('pending_manual');
});

maybe('在售列表可见，我的列表可查', async () => {
  const list = await request(app).post('/api/v1/items/list').send({ page: 1, pageSize: 10 });
  expect(list.body.code).toBe(0);
  expect(list.body.data.list.some((i) => i.id === itemId)).toBe(true);

  const mine = await request(app)
    .post('/api/v1/items/mine')
    .set('Authorization', `Bearer ${token}`)
    .send({ page: 1, pageSize: 10 });
  expect(mine.body.data.list.some((i) => i.id === itemId)).toBe(true);
});

maybe('编辑描述 -> tagStatus 重置待提取', async () => {
  const res = await request(app)
    .post('/api/v1/items/update')
    .set('Authorization', `Bearer ${token}`)
    .send({ id: itemId, description: '更新后的描述：九成新教材，附赠考研笔记' });
  expect(res.body.code).toBe(0);
  expect(res.body.data.tagStatus).toBe('pending_manual');
});

maybe('下架与重新上架', async () => {
  const off = await request(app)
    .post('/api/v1/items/status')
    .set('Authorization', `Bearer ${token}`)
    .send({ id: itemId, action: 'offline' });
  expect(off.body.data.status).toBe('offline');

  const again = await request(app)
    .post('/api/v1/items/list')
    .send({ page: 1, pageSize: 50 });
  expect(again.body.data.list.some((i) => i.id === itemId)).toBe(false);

  const republish = await request(app)
    .post('/api/v1/items/status')
    .set('Authorization', `Bearer ${token}`)
    .send({ id: itemId, action: 'republish' });
  expect(republish.body.data.status).toBe('on_sale');
});

maybe('非归属者无权编辑物品 -> 2003', async () => {
  // 注册第二个用户尝试编辑
  const stu2 = `97${String(stamp).slice(-6)}`;
  const email2 = `${stu2}@test.edu.cn`;
  const codeRes = await request(app).post('/api/v1/auth/send-code').send({ email: email2 });
  const reg = await request(app).post('/api/v1/auth/register').send({
    studentNo: stu2, email: email2, code: codeRes.body.data.echoed,
    password, nickname: '路人甲',
  });
  const res = await request(app)
    .post('/api/v1/items/update')
    .set('Authorization', `Bearer ${reg.body.data.accessToken}`)
    .send({ id: itemId, title: '恶意篡改' });
  expect(res.status).toBe(403);
  expect(res.body.code).toBe(2003);
});

maybe('需求发布与查询', async () => {
  const res = await request(app)
    .post('/api/v1/demands/create')
    .set('Authorization', `Bearer ${token}`)
    .send({ content: '想找一本考研用的高数教材，九成新以上，最好带笔记' });
  expect(res.body.code).toBe(0);
  expect(res.body.data.status).toBe('matching');
  demandId = res.body.data.id;

  const mine = await request(app)
    .post('/api/v1/demands/mine')
    .set('Authorization', `Bearer ${token}`)
    .send({ page: 1, pageSize: 10 });
  expect(mine.body.data.list.some((d) => d.id === demandId)).toBe(true);
});

maybe('发布物品标题缺失 -> 1001', async () => {
  const res = await request(app)
    .post('/api/v1/items/create')
    .set('Authorization', `Bearer ${token}`)
    .send({ description: '只有描述没有标题的物品发布请求' });
  expect(res.status).toBe(400);
  expect(res.body.code).toBe(1001);
});

maybe('图片上传 -> 返回 URL', async () => {
  // 1x1 PNG
  const png = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63fcffff3f030005fe02fea72d5e290000000049454e44ae426082',
    'hex'
  );
  const res = await request(app)
    .post('/api/v1/items/upload-image')
    .set('Authorization', `Bearer ${token}`)
    .attach('file', png, { filename: 'test.png', contentType: 'image/png' });
  expect(res.body.code).toBe(0);
  expect(res.body.data.url).toMatch(/^\/uploads\/.+\.png$/);
});

maybe('非法图片类型 -> 1001', async () => {
  const res = await request(app)
    .post('/api/v1/items/upload-image')
    .set('Authorization', `Bearer ${token}`)
    .attach('file', Buffer.from('fake text'), { filename: 'a.txt', contentType: 'text/plain' });
  expect(res.status).toBe(400);
  expect(res.body.code).toBe(1001);
});

afterAll(async () => {
  if (await dbUp.catch(() => false)) await sequelize.close();
});
