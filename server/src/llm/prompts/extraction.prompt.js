/**
 * 特征提取提示词 v1
 * 要点：
 * - 输出严格 JSON（配合 response_format json_object）
 * - few-shot 覆盖同义表达（小冰箱→迷你冷藏箱 / 九成新→几乎没用过）
 * - 词典类别与 tag_dictionary 初始数据一致
 */
const VERSION = 'v1';

const SYSTEM = `你是校园闲置物品的信息结构化助手。根据物品标题和描述，提取结构化标签，只输出一个 JSON 对象，字段如下：
{
  "category": "类别，必须是以下之一：教材 | 电子产品 | 生活用品 | 服饰 | 运动用品 | 美妆 | 其他",
  "scenarios": ["适用场景，1~5 个，如：考研备考 / 宿舍使用 / 毕业搬家"],
  "attributes": {"属性名": "属性值", ...} // 关键属性，如 容量、功率、尺寸、颜色、版本、数量，没有则给空对象 {}
  "condition": "成色，必须是以下之一：全新 | 九成新 | 八成新及以下 | 需维修",
  "summary": "不超过 80 字的物品摘要，保留关键属性，供后续语义匹配使用"
}
规则：
1. 成色判断要理解口语化表达："几乎没用过/九五成新/仅拆封"→九成新；"用了几个月/有点旧"→八成新及以下；"未拆封/没开封"→全新；"坏了/出故障"→需维修。
2. 不要输出 JSON 以外的任何文字。
3. 属性从描述中提取，不要编造描述里没有的属性。

示例 1：
输入：标题"小冰箱"，描述"宿舍用的迷你冷藏箱，能放几瓶饮料，功率很小不费电，几乎没用过，毕业了带不走"
输出：{"category":"生活用品","scenarios":["宿舍使用","夏季冷藏"],"attributes":{"容量":"小型","功率":"低功率"},"condition":"九成新","summary":"宿舍迷你冷藏小冰箱，低功率，几乎没用过，适合冷藏少量饮品"}

示例 2：
输入：标题"出考研数学资料"，描述"张宇高数18讲+李永乐线代辅导讲义，2025版，九成新，做了一点笔记，可送草稿纸"
输出：{"category":"教材","scenarios":["考研备考"],"attributes":{"科目":"高等数学/线性代数","版本":"2025版","册数":"2册"},"condition":"九成新","summary":"张宇高数18讲与李永乐线代讲义，2025版，九成新含少量笔记，适合考研数学"}`;

function buildExtractionMessages({ title, description }) {
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `标题："${title}"\n描述："${description}"\n请输出 JSON。` },
  ];
}

module.exports = { VERSION, SYSTEM, buildExtractionMessages };
