const { z } = require('zod');

const titleSchema = z.string().trim().min(1, '标题不能为空').max(100);
const descSchema = z.string().trim().min(5, '描述至少 5 个字').max(5000);

const idSchema = z.object({
  id: z.coerce.number().int().positive('无效的 ID'),
});

const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

const createItemSchema = z.object({
  title: titleSchema,
  description: descSchema,
  images: z.array(z.string().url().max(500)).max(9).optional().default([]),
  location: z.string().trim().max(128).optional(),
});

const updateItemSchema = z.object({
  id: z.coerce.number().int().positive(),
  title: titleSchema.optional(),
  description: descSchema.optional(),
  images: z.array(z.string().url().max(500)).max(9).optional(),
  location: z.string().trim().max(128).optional(),
});

const changeItemStatusSchema = z.object({
  id: z.coerce.number().int().positive(),
  action: z.enum(['offline', 'republish']),
});

const createDemandSchema = z.object({
  content: z.string().trim().min(5, '需求描述至少 5 个字').max(2000),
});

const matchesSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const feedbackSchema = z.object({
  id: z.coerce.number().int().positive('无效的需求 ID'),
  itemId: z.coerce.number().int().positive('无效的物品 ID'),
  score: z.coerce.number().min(0).max(1).optional(),
  reason: z.string().trim().max(500).optional(),
});

const handoverConfirmSchema = z.object({
  demandId: z.coerce.number().int().positive('无效的需求 ID'),
  itemId: z.coerce.number().int().positive('无效的物品 ID'),
});

const handoverDecideSchema = z
  .object({
    id: z.coerce.number().int().positive('无效的请求 ID'),
    action: z.enum(['accept', 'reject', 'cancel']),
    location: z.string().trim().min(1, '请填写交接地点').max(128).optional(),
    remark: z.string().trim().max(255).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.action === 'accept' && !val.location) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['location'], message: '同意交接时必须填写交接地点' });
    }
  });

module.exports = {
  idSchema,
  pageSchema,
  createItemSchema,
  updateItemSchema,
  changeItemStatusSchema,
  createDemandSchema,
  matchesSchema,
  feedbackSchema,
  handoverConfirmSchema,
  handoverDecideSchema,
};
