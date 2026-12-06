/**
 * 评估指标计算单测：computeMetrics 的标准 IR 定义。
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';

const { computeMetrics } = (() => {
  // 从 run.js 提取纯函数（run.js 执行 main 会连库，这里内联同源实现做契约测试）
  const src = require('fs').readFileSync(require('path').resolve(__dirname, '../../eval/run.js'), 'utf8');
  const match = src.match(/function computeMetrics[\s\S]*?\n\}/);
  if (!match) throw new Error('computeMetrics not found in eval/run.js');
  // eslint-disable-next-line no-new-func
  return { computeMetrics: new Function(`${match[0]}; return computeMetrics;`)() };
})();

describe('computeMetrics（与 eval/run.js 同源契约）', () => {
  test('Top-1 命中唯一相关物品', () => {
    const m = computeMetrics([10, 2, 3, 4, 5], [10]);
    expect(m.hit).toBe(true);
    expect(m.precisionAt5).toBeCloseTo(0.2);
    expect(m.recallAt5).toBe(1);
    expect(m.rr).toBe(1);
    expect(m.firstHitRank).toBe(1);
  });

  test('Top-3 命中', () => {
    const m = computeMetrics([1, 2, 10, 4, 5], [10]);
    expect(m.hit).toBe(true);
    expect(m.rr).toBeCloseTo(1 / 3);
    expect(m.firstHitRank).toBe(3);
    expect(m.precisionAt5).toBeCloseTo(0.2);
    expect(m.recallAt5).toBe(1);
  });

  test('未命中', () => {
    const m = computeMetrics([1, 2, 3, 4, 5], [10, 11]);
    expect(m.hit).toBe(false);
    expect(m.precisionAt5).toBe(0);
    expect(m.recallAt5).toBe(0);
    expect(m.rr).toBe(0);
    expect(m.firstHitRank).toBeNull();
  });

  test('多相关物品部分命中（2 命中 1）', () => {
    const m = computeMetrics([1, 10, 3, 4, 5], [10, 11]);
    expect(m.hit).toBe(true);
    expect(m.precisionAt5).toBeCloseTo(0.2);
    expect(m.recallAt5).toBeCloseTo(0.5);
  });

  test('多相关物品全命中', () => {
    const m = computeMetrics([10, 11, 3, 4, 5], [10, 11]);
    expect(m.precisionAt5).toBeCloseTo(0.4);
    expect(m.recallAt5).toBe(1);
    expect(m.rr).toBe(1);
  });

  test('top5 截断生效（命中在第 6 位不计）', () => {
    const m = computeMetrics([1, 2, 3, 4, 5, 10], [10]);
    expect(m.hit).toBe(false);
    expect(m.precisionAt5).toBe(0);
  });
});
