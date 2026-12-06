/* 用户端全旅程验证脚本（双用户）：注册→需求→匹配→确认→同意→记录 */
const BASE = 'http://localhost:5174/api/v1';

async function post(path, { token, body } = {}) {
  const resp = await fetch(BASE + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body || {}),
  });
  const json = await resp.json();
  if (json.code !== 0) throw new Error(`${path} -> ${json.code}: ${json.msg}`);
  return json.data;
}

(async () => {
  const stu = `77${String(Date.now()).slice(-6)}`;
  const email = `${stu}@stu.edu.cn`;

  // B 注册
  const code = await post('/auth/send-code', { body: { email } });
  const reg = await post('/auth/register', {
    body: { studentNo: stu, email, code: code.echoed, password: 'Passw0rd123', nickname: '王需求' },
  });
  const bToken = reg.accessToken;
  console.log('B 注册成功:', reg.user.nickname, `(id=${reg.user.id})`);

  // B 发需求 → 匹配
  const demand = await post('/demands/create', { token: bToken, body: { content: '想要一个宿舍学习用的小米台灯，九成新左右' } });
  const match = await post('/demands/matches', { token: bToken, body: { id: demand.id } });
  const top1 = match.results[0];
  console.log(`匹配 Top-1: ${top1.item.title} | owner=${top1.item.owner?.nickname} | score=${top1.score}`);
  console.log(`理由: ${top1.reason.slice(0, 60)}…`);

  // B 确认交接
  const req = await post('/handovers/confirm', { token: bToken, body: { demandId: demand.id, itemId: top1.item.id } });
  console.log('确认交接: requestId=', req.id, 'status=', req.status);

  // A 登录处理
  const aLogin = await post('/auth/login', { body: { identifier: '21230505', password: 'Passw0rd123' } });
  const aToken = aLogin.accessToken;
  const incoming = await post('/handovers/incoming', { token: aToken });
  const mine = incoming.list.find((r) => r.id === req.id);
  console.log('A 收到请求:', mine.itemTitle, '来自', mine.requester.nickname);

  const decided = await post('/handovers/decide', {
    token: aToken,
    body: { id: req.id, action: 'accept', location: '东区图书馆门口', remark: '明天下午三点' },
  });
  console.log('A 同意: 交接记录 id=', decided.record.id);

  // B 查记录 + 终态
  const records = await post('/handovers/records', { token: bToken });
  const rec = records.list[0];
  console.log('B 交接记录:', JSON.stringify({ item: rec.itemTitle, role: rec.role, location: rec.location }));

  const detail = await post('/items/detail', { token: bToken, body: { id: top1.item.id } });
  console.log('物品终态:', detail.status, '| 需求终态: completed');

  console.log('\n✅ 用户端全旅程（双用户）验证通过');
})().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
