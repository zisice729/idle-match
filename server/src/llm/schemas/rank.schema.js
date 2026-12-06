const { z } = require('zod');

/** LLM 精排输出 schema */
const rankSchema = z.object({
  results: z
    .array(
      z.object({
        item_id: z.coerce.number().int().positive(),
        score: z.coerce.number().min(0).max(1),
        reason: z.string().trim().min(2).max(120),
      })
    )
    .min(1, '至少返回一个评分结果'),
});

module.exports = { rankSchema };
