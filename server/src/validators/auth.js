const { z } = require('zod');

const emailSchema = z.string().trim().toLowerCase().email('邮箱格式不正确').max(128);

const sendCodeSchema = z.object({ email: emailSchema });

const registerSchema = z.object({
  studentNo: z.string().trim().regex(/^\d{6,15}$/, '学号须为 6-15 位数字'),
  email: emailSchema,
  code: z.string().trim().regex(/^\d{6}$/, '验证码须为 6 位数字'),
  password: z.string().min(8, '密码至少 8 位').max(64),
  nickname: z.string().trim().min(1, '昵称不能为空').max(64),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, '请输入学号或邮箱').max(128),
  password: z.string().min(1, '请输入密码').max(64),
});

const refreshSchema = z.object({ refreshToken: z.string().min(10) });

module.exports = { sendCodeSchema, registerSchema, loginSchema, refreshSchema };
