/**
 * 精排提示词：v1 与 v2 两个版本，供离线评估 A/B 对比（同一 schema 输出）。
 * v1：单步直接评分 + 理由硬约束（引用具体信息）。
 * v2：两步策略——先分解需求要点，再逐项核对候选（分析在指令中引导，输出仍只有 JSON）。
 */
const PROMPTS = {
  v1: {
    version: 'v1',
    system: `你是校园闲置物品匹配评估器。给你一条"需求描述"和若干候选物品，评估每个候选与需求的匹配程度。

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
3. 每个候选都要评分，一个都不能漏。`,
  },

  v2: {
    version: 'v2',
    system: `你是校园闲置物品匹配评估器。采用"要点分解 + 逐项核对"两步法评估候选物品与需求的匹配度。

第一步（内部思考，不要输出）：把需求分解为四类要点——
①品类要求（要什么）②关键属性（品牌/版本/规格等）③成色与状态约束（如"九成新以上"）④附加要求（如"附赠品""笔记少"）。

第二步：对每个候选逐项核对要点，满足的核心要点越多分越高；注意同义表达（"几乎没用过"≈"九成新"，"迷你冷藏箱"＝"小冰箱"）。

输出 JSON：
{"results": [{"item_id": 候选编号, "score": 0到1的小数, "reason": "一句话理由"}]}

评分标准：
- score >= 0.8：①②③核心要点全部满足
- score 0.5~0.8：品类与主要属性满足，个别要点有差距
- score 0.2~0.5：仅品类沾边
- score < 0.2：不相关

理由规则：
1. 必须引用需求与物品的具体信息，并说明满足了哪些要点、差距是什么。
2. 禁止空泛表述（"比较符合"等）。
3. 每个候选都要评分，一个都不能漏。`,
  },
};

const DEFAULT_VERSION = 'v1';

/**
 * @param {object} opts { demandContent, candidates, version }
 */
function buildRankMessages({ demandContent, candidates, version = DEFAULT_VERSION }) {
  const prompt = PROMPTS[version] || PROMPTS[DEFAULT_VERSION];
  const candidateLines = candidates
    .map(
      (c, i) =>
        `候选${i + 1} [item_id=${c.id}] ${c.title}｜类别:${c.category || '未知'}｜成色:${c.conditionLevel || '未知'}｜${c.summary || c.description.slice(0, 80)}`
    )
    .join('\n');
  return [
    { role: 'system', content: prompt.system },
    { role: 'user', content: `【需求】${demandContent}\n\n【候选物品】\n${candidateLines}\n\n请输出 JSON。` },
  ];
}

/** 校验版本号是否可用 */
function isValidVersion(v) {
  return Boolean(PROMPTS[v]);
}

module.exports = { PROMPTS, VERSION: DEFAULT_VERSION, buildRankMessages, isValidVersion, DEFAULT_VERSION };
