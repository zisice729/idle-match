/**
 * LLM 网关：所有 LLM 调用的统一入口。
 * 职责：并发闸门 / 每分钟限流 / 熔断 / 超时 / 分类重试 / JSON 解析 / schema 校验 / 全量调用日志。
 *
 * 错误类型（error_type）：
 *  - schema_invalid : 输出不符合 schema → self-correct 重试
 *  - timeout        : 请求超时 → 退避重试
 *  - network        : 连接失败 → 退避重试
 *  - upstream       : 上游 5xx/其他 → 退避重试
 *  - rate_limit     : 上游 429 或本地限流 → 不重试（快速失败走降级）
 *  - circuit_open   : 熔断中 → 不重试
 *  - not_configured : 未配置 LLM → 不重试
 */
const config = require('../config');
const logger = require('../utils/logger');
const { LlmCallLog } = require('../models');

class GatewayError extends Error {
  constructor(type, message, raw) {
    super(message);
    this.name = 'GatewayError';
    this.type = type;
    this.raw = raw;
  }
}

// ---- 并发闸门（信号量 + 排队） ----
class Semaphore {
  constructor(n) {
    this.free = n;
    this.queue = [];
  }

  async acquire() {
    if (this.free > 0) {
      this.free -= 1;
      return;
    }
    await new Promise((resolve) => this.queue.push(resolve));
  }

  release() {
    const next = this.queue.shift();
    if (next) next();
    else this.free += 1;
  }
}
const semaphore = new Semaphore(config.llm.maxConcurrency);

// ---- 每分钟本地限流 ----
let minuteCount = 0;
let minuteStart = Date.now();
function checkRateLimit() {
  const now = Date.now();
  if (now - minuteStart >= 60000) {
    minuteStart = now;
    minuteCount = 0;
  }
  if (minuteCount >= config.llm.rateLimitPerMin) {
    throw new GatewayError('rate_limit', 'LLM 每分钟调用次数超限');
  }
  minuteCount += 1;
}

// ---- 熔断器：60s 窗口内超时/网络/上游失败 >= 5 次 → 熔断 60s ----
const breaker = { failures: [], openUntil: 0 };
function breakerCheck() {
  if (Date.now() < breaker.openUntil) {
    throw new GatewayError('circuit_open', 'LLM 服务熔断中，稍后自动恢复');
  }
}
function breakerRecord(type) {
  if (!['timeout', 'network', 'upstream'].includes(type)) return;
  const now = Date.now();
  breaker.failures = breaker.failures.filter((t) => now - t < 60000);
  breaker.failures.push(now);
  if (breaker.failures.length >= 5) {
    breaker.openUntil = now + 60000;
    logger.warn('llm circuit opened for 60s');
  }
}

// ---- JSON 解析：容忍 ```json 围栏与前后杂文本 ----
function extractJson(text) {
  if (!text) throw new GatewayError('schema_invalid', '模型输出为空');
  let s = text.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new GatewayError('schema_invalid', '输出中未找到 JSON 对象', text);
  }
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch (err) {
    throw new GatewayError('schema_invalid', `JSON 解析失败: ${err.message}`, text);
  }
}

function classifyHttpError(err) {
  if (err instanceof GatewayError) return err.type;
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'timeout';
  if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND' || err.cause) return 'network';
  return 'network';
}

async function chatCompletion(messages, timeoutMs, temperature) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${config.llm.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`,
      },
      body: JSON.stringify({
        model: config.llm.model,
        messages,
        temperature,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    if (res.status === 429) {
      const retryAfter = res.headers.get('retry-after');
      throw new GatewayError('rate_limit', `上游限流${retryAfter ? `，建议 ${retryAfter}s 后重试` : ''}`);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new GatewayError('upstream', `上游错误 HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new GatewayError('upstream', '响应缺少 content');
    return { content, usage: data.usage };
  } finally {
    clearTimeout(timer);
  }
}

async function logCall({ scene, promptVersion, usage, start, success, attempt, refId, errorType }) {
  try {
    await LlmCallLog.create({
      scene,
      model: config.llm.model,
      promptVersion,
      inputTokens: usage?.prompt_tokens ?? null,
      outputTokens: usage?.completion_tokens ?? null,
      costMs: Date.now() - start,
      success,
      attempt,
      errorType,
      refId,
    });
  } catch (err) {
    logger.warn({ err: err.message }, 'llm_call_logs write failed');
  }
}

/**
 * 统一调用入口
 * @param {object} opts { scene, promptVersion, messages, schema, timeoutMs, temperature, refId, maxAttempts }
 * @returns {object} schema 校验通过的数据
 */
async function callLLM({
  scene,
  promptVersion,
  messages,
  schema,
  timeoutMs = 15000,
  temperature = 0.1,
  refId = null,
  maxAttempts = 2,
}) {
  if (!config.llm.apiKey || !config.llm.baseUrl) {
    throw new GatewayError('not_configured', 'LLM 未配置');
  }

  let lastErr = null;
  let current = messages;
  let lastRaw = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const start = Date.now();
    await semaphore.acquire();
    let usage = null;
    let rawContent = null;
    try {
      breakerCheck();
      checkRateLimit();
      const result = await chatCompletion(current, timeoutMs, temperature);
      rawContent = result.content;
      usage = result.usage;
      const obj = extractJson(rawContent);
      const parsed = schema.safeParse(obj);
      if (!parsed.success) {
        const detail = parsed.error.issues
          .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
          .join('; ')
          .slice(0, 300);
        throw new GatewayError('schema_invalid', `输出不符合 schema: ${detail}`, rawContent);
      }
      breaker.failures = []; // 成功清空熔断计数
      await logCall({ scene, promptVersion, usage, start, success: true, attempt, refId, errorType: null });
      return parsed.data;
    } catch (err) {
      const type = err instanceof GatewayError ? err.type : classifyHttpError(err);
      breakerRecord(type);
      lastErr = err;
      lastRaw = rawContent;
      await logCall({ scene, promptVersion, usage, start, success: false, attempt, refId, errorType: type });
      logger.warn({ scene, type, attempt, err: err.message }, 'llm call failed');

      const retryable = ['schema_invalid', 'timeout', 'network', 'upstream'].includes(type);
      if (!retryable || attempt >= maxAttempts) break;

      if (type === 'schema_invalid') {
        // self-correct：附上一次错误输出要求修正
        current = [
          ...messages,
          { role: 'assistant', content: lastRaw || '' },
          {
            role: 'user',
            content: `你上一次的输出不满足要求：${lastErr.message}。请严格按 JSON Schema 重新输出，只输出 JSON 对象本身。`,
          },
        ];
      } else {
        await new Promise((r) => setTimeout(r, 1000 * attempt)); // 指数退避 1s→2s
      }
    } finally {
      semaphore.release();
    }
  }
  throw lastErr;
}

function llmReady() {
  return Boolean(config.llm.apiKey && config.llm.baseUrl && config.llm.model);
}

module.exports = { callLLM, GatewayError, extractJson, llmReady };
