const express = require('express');
const { getDbState } = require('../db/sequelize');
const config = require('../config');
const { ok } = require('../utils/response');

const router = express.Router();

router.get('/health', (req, res) => {
  ok(res, {
    service: 'idle-match-server',
    env: config.env,
    version: '0.1.0',
    db: getDbState(),
    time: new Date().toISOString(),
  });
});

module.exports = router;
