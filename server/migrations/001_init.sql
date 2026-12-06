-- idle-match 初始表结构（对应开发方案 §5）
-- 依赖: MySQL 8.0, utf8mb4, ngram 全文索引

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_no     VARCHAR(32)  NOT NULL UNIQUE COMMENT '学号',
  email          VARCHAR(128) NOT NULL UNIQUE COMMENT '校园邮箱',
  email_verified TINYINT(1)   NOT NULL DEFAULT 0,
  password_hash  VARCHAR(100) NOT NULL,
  nickname       VARCHAR(64)  NOT NULL,
  role           ENUM('user','admin') NOT NULL DEFAULT 'user',
  status         ENUM('active','banned') NOT NULL DEFAULT 'active',
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户';

CREATE TABLE IF NOT EXISTS items (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id         BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(100) NOT NULL,
  description     TEXT NOT NULL,
  images          JSON COMMENT '图片URL数组',
  location        VARCHAR(128) COMMENT '期望交接地点',
  status          ENUM('pending_extract','on_sale','handover_pending','handed_over','offline')
                  NOT NULL DEFAULT 'pending_extract',
  category        VARCHAR(32) NULL,
  scenarios       JSON NULL COMMENT '适用场景数组',
  attributes      JSON NULL COMMENT '关键属性键值对',
  condition_level ENUM('全新','九成新','八成新及以下','需维修') NULL,
  summary         VARCHAR(200) NULL COMMENT 'LLM 生成摘要',
  embedding       JSON NULL COMMENT 'summary 向量',
  tag_status      ENUM('extracted','pending_manual','manual_fixed') NOT NULL DEFAULT 'pending_extract',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_status_created (status, created_at),
  INDEX idx_category (category),
  INDEX idx_user (user_id),
  FULLTEXT idx_ft_title_desc (title, description) WITH PARSER ngram
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='闲置物品';

CREATE TABLE IF NOT EXISTS demands (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  content    TEXT NOT NULL COMMENT '自然语言需求描述',
  status     ENUM('matching','awaiting_confirm','completed','closed') NOT NULL DEFAULT 'matching',
  embedding  JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='需求';

CREATE TABLE IF NOT EXISTS tag_dictionary (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tag_type        ENUM('category','condition','scenario','attribute_key','attribute_value') NOT NULL,
  canonical_value VARCHAR(64) NOT NULL COMMENT '规范值',
  aliases         JSON COMMENT '同义值数组',
  source          ENUM('llm','manual') NOT NULL DEFAULT 'manual',
  hit_count       INT UNSIGNED NOT NULL DEFAULT 0,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_type_value (tag_type, canonical_value)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='标签词典';

CREATE TABLE IF NOT EXISTS match_logs (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demand_id         BIGINT UNSIGNED NOT NULL,
  user_id           BIGINT UNSIGNED NOT NULL,
  recall_count      INT NOT NULL,
  recall_source     ENUM('hybrid','keyword_only','vector_only','fallback') NOT NULL,
  recall_cost_ms    INT NULL,
  rank_count        INT NULL,
  rank_degraded     TINYINT(1) NOT NULL DEFAULT 0,
  rank_cost_ms      INT NULL,
  llm_model         VARCHAR(64) NULL,
  prompt_version    VARCHAR(16) NULL,
  top5_items        JSON NULL,
  confirmed_item_id BIGINT UNSIGNED NULL,
  clicked           TINYINT(1) NOT NULL DEFAULT 0,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_demand (demand_id),
  INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='匹配日志';

CREATE TABLE IF NOT EXISTS low_quality_matches (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demand_id  BIGINT UNSIGNED NOT NULL,
  item_id    BIGINT UNSIGNED NOT NULL,
  score      FLOAT NULL,
  reason     VARCHAR(500) NULL,
  reviewed   TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_demand_item (demand_id, item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='低质量匹配';

CREATE TABLE IF NOT EXISTS handover_requests (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demand_id    BIGINT UNSIGNED NOT NULL,
  item_id      BIGINT UNSIGNED NOT NULL,
  requester_id BIGINT UNSIGNED NOT NULL COMMENT '需求方',
  owner_id     BIGINT UNSIGNED NOT NULL COMMENT '物品方',
  status       ENUM('pending','accepted','rejected','expired') NOT NULL DEFAULT 'pending',
  expires_at   DATETIME NOT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_owner_status (owner_id, status),
  INDEX idx_item (item_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='交接请求';

CREATE TABLE IF NOT EXISTS handover_records (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id  BIGINT UNSIGNED NOT NULL,
  item_id     BIGINT UNSIGNED NOT NULL,
  demander_id BIGINT UNSIGNED NOT NULL,
  owner_id    BIGINT UNSIGNED NOT NULL,
  location    VARCHAR(128) NOT NULL,
  handed_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  remark      VARCHAR(255) NULL,
  INDEX idx_demander (demander_id),
  INDEX idx_owner (owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='交接记录';

CREATE TABLE IF NOT EXISTS llm_call_logs (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  scene          ENUM('extraction','ranking','embedding') NOT NULL,
  model          VARCHAR(64) NOT NULL,
  prompt_version VARCHAR(16) NOT NULL,
  input_tokens   INT NULL,
  output_tokens  INT NULL,
  cost_ms        INT NOT NULL,
  success        TINYINT(1) NOT NULL,
  attempt        TINYINT NOT NULL DEFAULT 1,
  degraded       TINYINT(1) NOT NULL DEFAULT 0,
  error_type     VARCHAR(64) NULL COMMENT 'schema_invalid/timeout/rate_limit/network',
  ref_id         BIGINT UNSIGNED NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_scene_created (scene, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='LLM 调用日志';

CREATE TABLE IF NOT EXISTS eval_samples (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demand_text TEXT NOT NULL,
  item_id     BIGINT UNSIGNED NULL,
  item_text   TEXT NULL,
  label       TINYINT(1) NOT NULL COMMENT '1=正例 0=负例',
  batch_no    VARCHAR(32) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_batch (batch_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='离线评估标注集';
