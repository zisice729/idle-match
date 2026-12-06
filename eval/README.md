# 离线评估（P6）

对精排提示词与模型做可复现的 A/B 对比评估，产出论文第 6 章的实验数据。

## 组成

| 文件 | 说明 |
|---|---|
| `corpus.js` | 受控语料：40 件标准物品（教材/电子产品/生活用品/服饰/运动/美妆/其他），固定文案，含同义表达陷阱（"迷你冷藏箱" vs "小冰箱"）与相近干扰项（多本教材） |
| `dataset.json` | 标注集：32 组样本，每组 = 需求描述 + 相关物品 key 列表（人工标注 ground truth） |
| `seed-corpus.js` | 语料种子：建 eval 专属用户 + 幂等写入 40 件物品（不走 LLM，标签/摘要固化，保证可复现） |
| `run.js` | 评估执行器：受限关键词召回（与生产同一 SQL + RRF 融合，仅限定语料池）→ LLM 精排（走生产 rank.service / 网关 / 审计链路）→ 指标计算 |
| `results/` | 评估结果存档（明细 JSON + 对比 Markdown 表） |

## 指标定义

- **Hit@5**：Top-5 中至少包含一个相关物品的样本比例
- **Precision@5**：|Top-5 ∩ 相关| / 5 的宏平均
- **Recall@5**：|Top-5 ∩ 相关| / |相关| 的宏平均
- **MRR**：第一个命中物品排名倒数的宏平均

## 使用

```bash
node eval/seed-corpus.js          # 1. 写入语料（幂等）
node eval/run.js --compare        # 2. v1 vs v2 提示词全量对比（64 次 LLM 调用，约 5-10 分钟）
node eval/run.js --prompt v1      # 单配置评估
node eval/run.js --prompt v2 --model deepseek-v4-pro --limit 5   # 换模型/快速试跑
```

结果写入 `eval/results/`：`detail-<version>-<时间>.json`（逐样本命中明细 + 理由）与 `comparison-<时间>.md`（论文可直接引用的指标表）。

## 方法说明（论文可引用）

- 评估池限定 eval 语料用户名下的 40 件物品，排除开发期产生的脏数据，保证**可复现**
- 召回 SQL 与生产 `recall.service.keywordRecall` 完全一致（ngram 全文索引 + RRF），仅增加 `user_id` 过滤
- 精排复用生产 `rank.service`（含网关限流/重试/防幻觉过滤/审计落库 `llm_call_logs`），实验环境与生产链路同源
- 提示词版本通过 `prompt_version` 字段落库，线上 `match_logs` 与离线 `llm_call_logs` 可交叉验证
