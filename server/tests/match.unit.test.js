/**
 * 匹配层单元测试：RRF 融合、LLM 精排后处理（防幻觉/排序/Top-5 截断）、降级路径。
 * gateway 用 jest.mock 控制，不联网。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';

jest.mock('../src/llm/gateway', () => ({
  callLLM: jest.fn(),
  llmReady: jest.fn(() => true),
  GatewayError: class GatewayError extends Error {
    constructor(type, msg) {
      super(msg);
      this.type = type;
    }
  },
}));

const { callLLM, llmReady } = require('../src/llm/gateway');
const { rrfFuse } = require('../src/services/recall.service');
const rankService = require('../src/services/rank.service');

describe('RRF 融合', () => {
  test('两路共同命中的物品得分最高', () => {
    const fused = rrfFuse([[{ id: 1 }, { id: 2 }, { id: 3 }], [{ id: 2 }, { id: 5 }]]);
    expect(fused[0].id).toBe(2);
    expect(fused.length).toBe(4);
  });

  test('排名越靠前 RRF 分越高', () => {
    const fused = rrfFuse([[{ id: 7 }, { id: 8 }]]);
    expect(fused[0].rrf).toBeGreaterThan(fused[1].rrf);
  });

  test('空列表安全', () => {
    expect(rrfFuse([[], []])).toEqual([]);
  });
});

describe('LLM 精排后处理', () => {
  const demand = { id: 1, content: '想找考研高数教材' };
  const candidates = [1, 2, 3, 4].map((i) => ({
    id: i,
    title: `物品${i}`,
    category: '教材',
    conditionLevel: '九成新',
    summary: `摘要${i}`,
    description: `描述${i}`,
  }));
  const recalledIds = [1, 2, 3, 4];

  beforeEach(() => {
    callLLM.mockReset();
    llmReady.mockReturnValue(true);
  });

  test('正常精排：过滤幻觉 id、按分排序、截断 Top-5', async () => {
    callLLM.mockResolvedValue({
      results: [
        { item_id: 2, score: 0.9, reason: '具体理由2' },
        { item_id: 999, score: 0.99, reason: '幻觉物品' },
        { item_id: 1, score: 0.7, reason: '具体理由1' },
        { item_id: 3, score: 0.8, reason: '具体理由3' },
        { item_id: 4, score: 0.6, reason: '具体理由4' },
        { item_id: 5, score: 0.95, reason: '不在召回集' },
      ],
    });
    const res = await rankService.rank(demand, candidates, recalledIds);
    expect(res.degraded).toBe(false);
    expect(res.top5.length).toBe(4); // 999 和 5 被过滤
    expect(res.top5.map((t) => t.item_id)).toEqual([2, 3, 1, 4]);
    expect(res.top5[0].score).toBe(0.9);
    expect(res.llmModel === undefined).toBe(true); // llm_model 由 match.service 写入
  });

  test('LLM 失败 -> 降级为召回顺序，理由置降级文案', async () => {
    callLLM.mockRejectedValue(new Error('timeout'));
    const res = await rankService.rank(demand, candidates, recalledIds);
    expect(res.degraded).toBe(true);
    expect(res.top5.length).toBe(4);
    expect(res.top5[0].item_id).toBe(1);
    expect(res.top5[0].reason).toContain('暂不可用');
    expect(res.promptVersion).toBeNull();
  });

  test('未配置 LLM -> 直接降级', async () => {
    llmReady.mockReturnValue(false);
    const res = await rankService.rank(demand, candidates, recalledIds);
    expect(res.degraded).toBe(true);
    expect(callLLM).not.toHaveBeenCalled();
  });
});
