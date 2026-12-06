const express = require('express');
const { authRequired } = require('../middleware/auth');
const market = require('../controllers/market.controller');
const { idSchema, pageSchema, createDemandSchema, matchesSchema, feedbackSchema } = require('../validators/common');
const wrap = require('../utils/asyncHandler');

const router = express.Router();

function validate(schema) {
  return (req, res, next) => {
    req.body = schema.parse(req.body || {});
    next();
  };
}

// 全站统一 POST；async 控制器必须 wrap，否则异常不会被 errorHandler 捕获
router.post('/create', authRequired, validate(createDemandSchema), wrap(market.createDemand));
router.post('/mine', authRequired, validate(pageSchema), wrap(market.myDemands));
router.post('/detail', authRequired, validate(idSchema), wrap(market.demandDetail));
router.post('/matches', authRequired, validate(matchesSchema), wrap(market.demandMatches));
router.post('/feedback', authRequired, validate(feedbackSchema), wrap(market.demandFeedback));
router.post('/rematch', authRequired, validate(matchesSchema), wrap(market.demandRematch));

module.exports = router;
