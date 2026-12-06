const { z } = require('zod');

/** LLM 结构化输出 schema：与 tag_dictionary 词典保持一致 */
const CATEGORIES = ['教材', '电子产品', '生活用品', '服饰', '运动用品', '美妆', '其他'];
const CONDITIONS = ['全新', '九成新', '八成新及以下', '需维修'];

const extractionSchema = z.object({
  category: z.enum(CATEGORIES),
  scenarios: z.array(z.string().trim().min(1).max(32)).min(1, '至少 1 个适用场景').max(5),
  attributes: z.record(z.string().min(1).max(64), z.string().min(1).max(128)),
  condition: z.enum(CONDITIONS),
  summary: z.string().trim().min(2, '摘要过短').max(80, '摘要不超过 80 字'),
});

module.exports = { extractionSchema, CATEGORIES, CONDITIONS };
