require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),

  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-change-me',
    accessTtl: process.env.JWT_ACCESS_TTL || '2h',
    refreshTtl: process.env.JWT_REFRESH_TTL || '7d',
  },

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    name: process.env.DB_NAME || 'idle_match',
    user: process.env.DB_USER || 'idle',
    password: process.env.DB_PASSWORD || '',
    // true: 连不上数据库则进程退出；false: 仅告警，/health 会标记 db=down
    strict: (process.env.DB_STRICT || 'false') === 'true',
  },

  // 校园邮箱后缀校验；置为空字符串则允许任意邮箱（仅限本地开发）
  campusEmailSuffix: process.env.CAMPUS_EMAIL_SUFFIX ?? '.edu.cn',

  llm: {
    provider: process.env.LLM_PROVIDER || 'deepseek',
    baseUrl: process.env.LLM_BASE_URL || '',
    apiKey: process.env.LLM_API_KEY || '',
    model: process.env.LLM_MODEL || '',
    embeddingModel: process.env.EMBEDDING_MODEL || '',
    timeoutExtractionMs: parseInt(process.env.LLM_TIMEOUT_EXTRACTION_MS || '15000', 10),
    timeoutRankMs: parseInt(process.env.LLM_TIMEOUT_RANK_MS || '30000', 10),
    maxConcurrency: parseInt(process.env.LLM_MAX_CONCURRENCY || '3', 10),
    rateLimitPerMin: parseInt(process.env.LLM_RATE_LIMIT_PER_MIN || '30', 10),
  },

  embedding: {
    // OpenAI 兼容 /embeddings 端点（Ollama: http://127.0.0.1:11434/v1，模型 bge-m3）
    // 留空则向量召回禁用，自动降级为纯关键词召回
    baseUrl: process.env.EMBEDDING_BASE_URL || '',
    apiKey: process.env.EMBEDDING_API_KEY || '',
    model: process.env.EMBEDDING_MODEL || '',
  },

  upload: {
    dir: process.env.UPLOAD_DIR || 'uploads',
    maxUploadMb: parseInt(process.env.MAX_UPLOAD_MB || '5', 10),
  },
};

module.exports = config;
