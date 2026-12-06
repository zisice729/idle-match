const express = require('express');
const path = require('path');
const config = require('./config');
const traceId = require('./middleware/traceId');
const { generalLimiter } = require('./middleware/rateLimit');
const errorHandler = require('./middleware/errorHandler');
const routes = require('./routes');

const app = express();

// 部署在 nginx 之后，取真实客户端 IP 用于限流
app.set('trust proxy', 1);

app.use(express.json({ limit: '2mb' }));
app.use(traceId);

// 开发环境直出图片（生产由 nginx 提供 /uploads）
if (config.env !== 'production') {
  app.use('/uploads', express.static(path.resolve(__dirname, '../', config.upload.dir), {
    maxAge: '7d',
  }));
}

// 全局限流
if (config.env !== 'test') {
  app.use('/api', generalLimiter);
}

app.use('/api/v1', routes);

// 404
app.use((req, res) => {
  res.status(404).json({ code: 3001, msg: '接口不存在' });
});

app.use(errorHandler);

module.exports = app;
