const express = require('express');
const { authRequired, adminRequired } = require('../middleware/auth');
const admin = require('../controllers/admin.controller');
const {
  adminPageSchema, adminUpdateTagSchema, adminFixTagsSchema, adminUserStatusSchema,
  lowQualityReviewSchema,
} = require('../validators/common');
const wrap = require('../utils/asyncHandler');

const router = express.Router();

function validate(schema) {
  return (req, res, next) => {
    req.body = schema.parse(req.body || {});
    next();
  };
}

// 全部接口需 admin 角色（全站统一 POST）
router.use(authRequired, adminRequired);

router.post('/tags', wrap(admin.tags));
router.post('/tags/update', validate(adminUpdateTagSchema), wrap(admin.updateTag));
router.post('/items/pending-tags', validate(adminPageSchema), wrap(admin.pendingTags));
router.post('/items/fix-tags', validate(adminFixTagsSchema), wrap(admin.fixTags));
router.post('/match-logs', validate(adminPageSchema), wrap(admin.matchLogs));
router.post('/match-stats', wrap(admin.matchStats));
router.post('/low-quality', validate(adminPageSchema), wrap(admin.lowQualityList));
router.post('/low-quality/review', validate(lowQualityReviewSchema), wrap(admin.reviewLowQuality));
router.post('/llm-logs', validate(adminPageSchema), wrap(admin.llmLogs));
router.post('/llm-stats', wrap(admin.llmStats));
router.post('/users', validate(adminPageSchema), wrap(admin.users));
router.post('/users/status', validate(adminUserStatusSchema), wrap(admin.setUserStatus));

module.exports = router;
