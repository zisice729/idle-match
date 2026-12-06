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
