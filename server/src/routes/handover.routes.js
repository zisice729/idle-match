const express = require('express');
const { authRequired } = require('../middleware/auth');
const handover = require('../controllers/handover.controller');
const { handoverConfirmSchema, handoverDecideSchema, idSchema } = require('../validators/common');
const wrap = require('../utils/asyncHandler');

const router = express.Router();

function validate(schema) {
  return (req, res, next) => {
    req.body = schema.parse(req.body || {});
    next();
  };
}

// 全站统一 POST。decide 的 accept 需 location，reject/cancel 不需要
router.post('/confirm', authRequired, validate(handoverConfirmSchema), wrap(handover.confirm));
router.post('/outgoing', authRequired, validate(idSchema.partial()), wrap(handover.outgoing));
router.post('/incoming', authRequired, validate(idSchema.partial()), wrap(handover.incoming));
router.post('/decide', authRequired, validate(handoverDecideSchema), wrap(handover.decide));
router.post('/records', authRequired, validate(idSchema.partial()), wrap(handover.records));

module.exports = router;
