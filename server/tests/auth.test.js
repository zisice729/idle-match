/**
 * 冒烟测试（不依赖数据库）：
 * 验证中间件链（traceId/限流/校验/统一响应）与认证路由的基础行为。
 * 需要数据库的完整流程（注册/登录）在环境就绪后运行 tests/auth.db.test.js。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';

const request = require('supertest');
const app = require('../src/app');

describe('基础链路', () => {
  test('GET /api/v1/health 返回统一响应结构', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.code).toBe(0);
    expect(res.body.data).toHaveProperty('db');
    expect(res.headers).toHaveProperty('x-trace-id');
  });

  test('未知接口返回 404 业务码 3001', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe(3001);
  });
});

describe('认证接口参数校验', () => {
  test('send-code 邮箱非法 -> 1001', async () => {
    const res = await request(app)
      .post('/api/v1/auth/send-code')
      .send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(1001);
  });

  test('send-code 非校园邮箱后缀 -> 1001', async () => {
    const res = await request(app)
      .post('/api/v1/auth/send-code')
      .send({ email: 'someone@gmail.com' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(1001);
    expect(res.body.msg).toMatch(/校园邮箱/);
  });

  test('register 学号格式非法 -> 1001', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        studentNo: 'abc',
        email: 'a@test.edu.cn',
        code: '123456',
        password: '12345678',
        nickname: 'test',
      });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(1001);
  });

  test('register 密码过短 -> 1001', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        studentNo: '21230505',
        email: 'a@test.edu.cn',
        code: '123456',
        password: '123',
        nickname: 'test',
      });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(1001);
  });

  test('POST /me 未带 token -> 2001', async () => {
    const res = await request(app).post('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe(2001);
  });

  test('POST /me 伪造 token -> 2001', async () => {
    const res = await request(app)
      .post('/api/v1/auth/me')
      .set('Authorization', 'Bearer fake.token.here');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe(2001);
  });
});
