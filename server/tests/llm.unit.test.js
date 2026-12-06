/**
 * LLM 网关单元测试（不联网）：JSON 解析容错 + schema 校验分支。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';

const { extractJson, GatewayError } = require('../src/llm/gateway');
const { extractionSchema } = require('../src/llm/schemas/extraction.schema');

const validTags = {
  category: '生活用品',
  scenarios: ['宿舍使用'],
  attributes: { 功率: '低功率' },
  condition: '九成新',
  summary: '宿舍迷你小冰箱，低功率，几乎没用过',
};

describe('extractJson 解析容错', () => {
  test('纯 JSON', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  test('```json 围栏', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  test('前后带说明文字', () => {
    expect(extractJson('好的，以下是结果：\n{"a":1}\n希望有帮助')).toEqual({ a: 1 });
  });

  test('空输出 -> schema_invalid', () => {
    expect(() => extractJson('')).toThrow(GatewayError);
    expect(() => extractJson('')).toThrow(/schema_invalid|为空/);
  });

  test('无 JSON 对象 -> schema_invalid', () => {
    expect(() => extractJson('抱歉我无法完成')).toThrow(GatewayError);
  });

  test('JSON 语法错误 -> schema_invalid', () => {
    expect(() => extractJson('{"a": 1,')).toThrow(GatewayError);
  });
});

describe('extractionSchema 校验', () => {
  test('合法标签通过', () => {
    const parsed = extractionSchema.safeParse(validTags);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.category).toBe('生活用品');
      expect(parsed.data.condition).toBe('九成新');
    }
  });

  test('未知 key 被剥离', () => {
    const parsed = extractionSchema.safeParse({ ...validTags, extra: 'x' });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.extra).toBeUndefined();
  });

  test('非法类别 -> 拒绝', () => {
    const parsed = extractionSchema.safeParse({ ...validTags, category: '家电' });
    expect(parsed.success).toBe(false);
  });

  test('非法成色 -> 拒绝', () => {
    const parsed = extractionSchema.safeParse({ ...validTags, condition: '挺新的' });
    expect(parsed.success).toBe(false);
  });

  test('scenarios 为空 -> 拒绝', () => {
    const parsed = extractionSchema.safeParse({ ...validTags, scenarios: [] });
    expect(parsed.success).toBe(false);
  });

  test('摘要过长 -> 拒绝', () => {
    const parsed = extractionSchema.safeParse({ ...validTags, summary: '长'.repeat(100) });
    expect(parsed.success).toBe(false);
  });
});
