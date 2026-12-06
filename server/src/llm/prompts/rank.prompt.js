/**
 * 精排提示词 v1：需求 + 召回候选 → 每个候选匹配分数(0~1) + 一句话理由。
 * 硬约束：理由必须引用需求与物品的具体信息，禁止空泛表述。
 */
const VERSION = 'v1';

const SYSTEM = `你是校园闲置物品匹配评估器。给你一条"需求描述"和若干候选物品，评估每个候选与需求的匹配程度。

输出 JSON：
{"results": [{"item_id": 候选编号, "score": 0到1的小数, "reason": "一句话理由"}]}

评分标准：
- score >= 0.8：核心诉求完全满足（品类对、关键属性吻合、成色可接受）
- score 0.5~0.8：部分满足，有可协商的差距
- score 0.2~0.5：勉强沾边
- score < 0.2：不相关

理由规则（最重要）：
1. 必须引用需求原文和物品描述中的具体信息，例如：『需求要"九成新以上考研教材"，该物品为"2025版张宇高数18讲"，仅写了两章笔记，匹配』
2. 禁止空泛表述：禁止"比较符合""基本匹配""还可以"这类没有具体信息的理由。
3. 每个候选都要评分，一个都不能漏。`;

function buildRankMessages({ demandContent, candidates }) {
  const candidateLines = candidates
    .map(
      (c, i) =>
        `候选${i + 1} [item_id=${c.id}] ${c.title}｜类别:${c.category || '未知'}｜成色:${c.conditionLevel || '未知'}｜${c.summary || c.description.slice(0, 80)}`
    )
    .join('\n');
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `【需求】${demandContent}\n\n【候选物品】\n${candidateLines}\n\n请输出 JSON。` },
  ];
}

module.exports = { VERSION, SYSTEM, buildRankMessages };
