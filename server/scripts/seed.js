/**
 * 种子数据：管理员账号 + 初始标签词典（类别/成色）。
 * 幂等：INSERT IGNORE。
 */
const bcrypt = require('bcryptjs');
const { sequelize } = require('../src/db/sequelize');
const logger = require('../src/utils/logger');

const ADMIN = {
  studentNo: '0000000000',
  email: 'admin@campus.edu.cn',
  password: process.env.SEED_ADMIN_PASSWORD || 'Admin@123456',
  nickname: '管理员',
};

async function run() {
  // 管理员
  const hash = await bcrypt.hash(ADMIN.password, 10);
  await sequelize.query(
    `INSERT IGNORE INTO users (student_no, email, email_verified, password_hash, nickname, role)
     VALUES (?, ?, 1, ?, ?, 'admin')`,
    { replacements: [ADMIN.studentNo, ADMIN.email, hash, ADMIN.nickname] }
  );
  logger.info({ studentNo: ADMIN.studentNo }, 'admin seeded');

  // 标签词典初始数据
  const categories = ['教材', '电子产品', '生活用品', '服饰', '运动用品', '美妆', '其他'];
  for (const c of categories) {
    await sequelize.query(
      `INSERT IGNORE INTO tag_dictionary (tag_type, canonical_value, aliases, source)
       VALUES ('category', ?, JSON_ARRAY(), 'manual')`,
      { replacements: [c] }
    );
  }
  const conditions = ['全新', '九成新', '八成新及以下', '需维修'];
  for (const [i, c] of conditions.entries()) {
    const aliases = [
      JSON.stringify(['未拆封', '未开封']),
      JSON.stringify(['9成新', '几乎没用过', '九五成新']),
      JSON.stringify(['8成新', '有点旧', '用了几个月']),
      JSON.stringify(['坏了', '出故障', '配件机']),
    ][i];
    await sequelize.query(
      `INSERT IGNORE INTO tag_dictionary (tag_type, canonical_value, aliases, source)
       VALUES ('condition', ?, CAST(? AS JSON), 'manual')`,
      { replacements: [c, aliases] }
    );
  }
  logger.info('tag dictionary seeded');
  await sequelize.close();
}

run().catch((err) => {
  logger.error({ err: err.message }, 'seed failed');
  process.exit(1);
});
