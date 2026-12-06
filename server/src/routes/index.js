const express = require('express');

const router = express.Router();

router.get('/', (req, res) => res.json({ code: 0, msg: 'idle-match api v1' }));
router.use('/', require('./health.routes'));
router.use('/auth', require('./auth.routes'));
router.use('/items', require('./item.routes'));
router.use('/demands', require('./demand.routes'));
router.use('/handovers', require('./handover.routes'));
router.use('/admin', require('./admin.routes'));

module.exports = router;
