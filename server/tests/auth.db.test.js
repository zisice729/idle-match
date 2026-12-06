/**
 * 认证模块 DB 集成测试：需要本地 MySQL 且已完成迁移。
 * DB 不可用时自动跳过（CI / 无库环境安全）。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';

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
const stu = `99${String(stamp).slice(-6)}`;
const email = `${stu}@test.edu.cn`;
const password = 'Passw0rd123';

async function getRealCode(emailAddr) {
  const res = await request(app).post('/api/v1/auth/send-code').send({ email: emailAddr });
  expect(res.body.code).toBe(0);
  // 开发/测试环境回显验证码
  return res.body.data.echoed;
}

maybe('注册→登录→me 全链路', async () => {
  const code = await getRealCode(email);
  const reg = await request(app).post('/api/v1/auth/register').send({
    studentNo: stu,
    email,
    code,
    password,
    nickname: '集成测试用户',
  });
  expect(reg.body.code).toBe(0);
  expect(reg.body.data.accessToken).toBeTruthy();

  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ identifier: stu, password });
  expect(login.body.code).toBe(0);

  const me = await request(app)
    .post('/api/v1/auth/me')
    .set('Authorization', `Bearer ${login.body.data.accessToken}`);
  expect(me.body.code).toBe(0);
  expect(me.body.data.studentNo).toBe(stu);
});

maybe('重复注册返回 3002 冲突', async () => {
  const code = await getRealCode(email);
  const reg = await request(app).post('/api/v1/auth/register').send({
    studentNo: stu,
    email,
    code,
    password,
    nickname: '重复用户',
  });
  expect(reg.status).toBe(409);
  expect(reg.body.code).toBe(3002);
});

maybe('refresh token 换新 access token', async () => {
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ identifier: stu, password });
  const rt = login.body.data.refreshToken;
  const refresh = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt });
  expect(refresh.body.code).toBe(0);
  expect(refresh.body.data.accessToken).toBeTruthy();
});

afterAll(async () => {
  if (await dbUp.catch(() => false)) await sequelize.close();
});
