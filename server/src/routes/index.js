const express = require('express');

const router = express.Router();

router.get('/', (req, res) => res.json({ code: 0, msg: 'idle-match api v1' }));
router.use('/', require('./health.routes'));
router.use('/auth', require('./auth.routes'));
router.use('/items', require('./item.routes'));
router.use('/demands', require('./demand.routes'));

// 后续模块在此追加：
// router.use('/items', require('./item.routes'));
// router.use('/demands', require('./demand.routes'));
// router.use('/handover-requests', require('./handover.routes'));
// router.use('/admin', require('./admin.routes'));

module.exports = router;
