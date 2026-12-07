# idle-match · 基于大语言模型的校园闲置物品语义匹配平台

2026 届本科毕业设计。用户用自然语言发布闲置物品与需求，LLM 自动提取结构化标签，并在需求与物品之间做语义级匹配（含匹配理由），完成「发布 — 提取 — 召回 — 精排 — 确认 — 交接」闭环。

> 边界：不训练/微调大模型；不做通用电商、跨校交易、物流配送、支付功能。

## 核心特性

- **LLM 特征提取**：发布物品后自动提取 `category / scenarios / attributes / condition` 结构化标签，JSON Schema 约束 + 校验 + 重试 + 降级（失败转人工补充）
- **召回—精排两阶段匹配**：关键词全文索引 + 向量相似度双路召回（RRF 融合）Top-20 → LLM 精排输出分数与一句话理由，取 Top-5
- **全链路降级**：任何 LLM 环节失败都有兜底路径，主业务不被阻塞；LLM 网关统一封装超时 / 重试 / 熔断 / 限流 / 调用日志
- **标签治理**：同义标签归一化词典 + 人工修正回写
- **可评估**：30+ 组人工标注匹配对，离线评估 Precision / Recall / Hit@5，支持提示词与模型 A/B 对比
- **确认交接**：双方确认生成交接记录，物品状态机流转

## 技术栈

| 层 | 选型 |
|---|---|
| 用户端 | Vue3 + Vite + Pinia |
| 管理端 | Vue3 + Vite + Element Plus + ECharts |
| 后端 | Node.js 20 + Express + Sequelize |
| 数据库 | MySQL 8.0（utf8mb4，ngram 全文索引） |
| LLM | OpenAI 兼容接口（DeepSeek 云端 / Ollama 本地，配置切换） |
| 部署 | Docker Compose 单机 |

## 目录结构

```
idle-match/
├── server/     # 后端：路由 / 服务 / LLM 网关 / 异步任务
├── web/        # 用户端
├── admin/      # 管理端
├── eval/       # 离线评估脚本 + 标注数据
├── docs/       # 设计文档、接口文档、评估报告
├── docker-compose.yml
└── README.md
```

## 快速开始

```bash
# 1. 配置环境变量
cp server/.env.example server/.env   # 填入 LLM_API_KEY 等

# 2. Docker Compose 启动（MySQL + 后端 + Nginx）
docker compose up -d

# 3. 初始化数据库
docker compose exec backend npm run migrate
docker compose exec backend npm run seed
```

本地开发（不使用 Docker）：

```bash
cd server && npm install && npm run dev   # 后端 http://localhost:3000
cd web && npm install && npm run dev      # 用户端 http://localhost:5174
cd admin && npm install && npm run dev    # 管理端 http://localhost:5173
```

### 启用向量召回（可选）

安装 Ollama 并拉取向量模型后，系统自动从"关键词召回"切换为"关键词+向量"混合召回（RRF 融合）：

```bash
# Windows：解压版 Ollama（程序/模型/数据全部在 D 盘，CPU 模式）
D:\zhangyubing\Ollama\start-ollama.cmd          # 启动 serve（:11434）
D:\zhangyubing\Ollama\ollama-d.cmd pull bge-m3  # 首次拉取向量模型（约 1.2GB）

# 为存量物品生成向量（新发布的物品由提取 worker 自动生成）
cd server && node scripts/backfill-embeddings.js
```

`server/.env` 中配置：`EMBEDDING_BASE_URL=http://localhost:11434/v1`、`EMBEDDING_MODEL=bge-m3`。
未配置时自动降级为纯关键词召回，主流程不受影响。

## 文档

- [开发方案（系统设计 / 数据库 / 接口 / 可靠性 / 测试评估）](docs/开发方案-校园闲置物品语义匹配平台.md)

## License

仅用于毕业设计与学习交流。
