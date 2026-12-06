const express = require('express');
const { z } = require('zod');
const { authRequired } = require('../middleware/auth');
const market = require('../controllers/market.controller');
const { uploadSingleImage } = require('../services/upload.service');
const wrap = require('../utils/asyncHandler');
const {
  idSchema, pageSchema, createItemSchema, updateItemSchema, changeItemStatusSchema,
} = require('../validators/common');

const router = express.Router();

const listSchema = pageSchema.extend({
  category: z.enum(['教材', '电子产品', '生活用品', '服饰', '运动用品', '美妆', '其他']).optional(),
});

function validate(schema) {
  return (req, res, next) => {
    req.body = schema.parse(req.body || {});
    next();
  };
}

// 全站统一 POST；async 控制器必须 wrap，否则异常不会被 errorHandler 捕获
router.post('/create', authRequired, validate(createItemSchema), wrap(market.createItem));
router.post('/mine', authRequired, validate(pageSchema), wrap(market.myItems));
router.post('/list', validate(listSchema), wrap(market.listItems));
router.post('/detail', validate(idSchema), wrap(market.itemDetail));
router.post('/update', authRequired, validate(updateItemSchema), wrap(market.updateItem));
router.post('/status', authRequired, validate(changeItemStatusSchema), wrap(market.changeItemStatus));
router.post('/upload-image', authRequired, uploadSingleImage, wrap(market.uploadedImage));

module.exports = router;
