const express = require('express');
const { authRequired } = require('../middleware/auth');
const market = require('../controllers/market.controller');
const { idSchema, pageSchema, createDemandSchema } = require('../validators/common');
const wrap = require('../utils/asyncHandler');

const router = express.Router();

function validate(schema) {
  return (req, res, next) => {
    req.body = schema.parse(req.body || {});
    next();
  };
}

// 全站统一 POST；P3 起在 create 内接入召回-精排并写 match_logs
router.post('/create', authRequired, validate(createDemandSchema), wrap(market.createDemand));
router.post('/mine', authRequired, validate(pageSchema), wrap(market.myDemands));
router.post('/detail', authRequired, validate(idSchema), wrap(market.demandDetail));
// router.post('/matches', ...)   P3: Top-5 匹配结果
// router.post('/feedback', ...)  P3: 不相关反馈
// router.post('/rematch', ...)   P3: 重新匹配

module.exports = router;
