/**
 * LLM 真连测试：验证 DeepSeek 接入 + 提取提示词 + schema 校验全链路。
 * 未配置 LLM_API_KEY 时自动跳过。单次调用约 2~5s。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';

const config = require('../src/config');
const hasKey = Boolean(config.llm.apiKey && config.llm.baseUrl);

const { callLLM, llmReady } = require('../src/llm/gateway');
const { buildExtractionMessages, VERSION } = require('../src/llm/prompts/extraction.prompt');
const { extractionSchema } = require('../src/llm/schemas/extraction.schema');
const rankService = require('../src/services/rank.service');

const maybeLive = (name, fn) =>
  test(name, async () => {
    if (!hasKey || !llmReady()) return console.log('  ↷ skip (no LLM key)');
    return fn();
  }, 60000);

maybeLive('真实 LLM 提取：口语化同义表达样本', async () => {
  const tags = await callLLM({
    scene: 'extraction',
    promptVersion: VERSION,
    messages: buildExtractionMessages({
      title: '宿舍神器',
      description: '迷你冷藏箱，放点饮料酸奶刚刚好，特别省电，买来基本没怎么用过，跟新的一样，快毕业了出掉',
    }),
    schema: extractionSchema,
    timeoutMs: config.llm.timeoutExtractionMs,
  });

  expect(tags.category).toBe('生活用品');
  expect(tags.condition).toBe('九成新');
  expect(tags.scenarios.length).toBeGreaterThanOrEqual(1);
  expect(tags.summary.length).toBeLessThanOrEqual(80);
  expect(typeof tags.attributes).toBe('object');
});

maybeLive('真实 LLM 提取：教材样本', async () => {
  const tags = await callLLM({
    scene: 'extraction',
    promptVersion: VERSION,
    messages: buildExtractionMessages({
      title: '出王道考研数据结构',
      description: '2026 版王道数据结构复习指导，九成新，写了三章笔记，附赠思维导图',
    }),
    schema: extractionSchema,
    timeoutMs: config.llm.timeoutExtractionMs,
  });

  expect(tags.category).toBe('教材');
  expect(['九成新', '八成新及以下']).toContain(tags.condition);
});

maybeLive('真实 LLM 精排：理由必须引用具体信息', async () => {
  const demand = { id: 999, content: '想找考研用的高数教材，九成新以上，最好没写过笔记' };
  const candidates = [
    { id: 11, title: '张宇高数18讲', category: '教材', conditionLevel: '九成新', summary: '2025版高数18讲，做了两章笔记', description: '2025版张宇高数18讲，九成新' },
    { id: 12, title: '小米台灯', category: '生活用品', conditionLevel: '九成新', summary: '三档亮度护眼台灯', description: '护眼台灯' },
    { id: 13, title: '李永乐线代讲义', category: '教材', conditionLevel: '全新', summary: '未拆封线代讲义', description: '全新未拆封' },
  ];
  const res = await rankService.rank(demand, candidates, [11, 12, 13]);

  expect(res.degraded).toBe(false);
  expect(res.top5.length).toBeGreaterThan(0);
  const top = res.top5[0];
  expect([11, 13]).toContain(top.item_id); // 教材类应排前
  expect(top.score).toBeGreaterThanOrEqual(0);
  expect(top.reason.length).toBeGreaterThan(5);
  // 理由不得是纯空泛表述（检查包含候选具体信息的关键字）
  expect(/教材|高数|线代|笔记|拆封|讲义|台灯/.test(res.top5.map((t) => t.reason).join(''))).toBe(true);
});
