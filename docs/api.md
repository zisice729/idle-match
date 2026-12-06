# idle-match API 文档（v1 · 全 POST 规范）

> 所有业务接口统一使用 `POST` 方法，参数置于 JSON body。
> 响应统一格式：`{ "code": 0, "msg": "ok", "data": {...} }`
> 鉴权：请求头 `Authorization: Bearer <accessToken>`（标注 🔐 的接口需要）。
> 错误码：0 成功 / 1001 参数 / 2001 未认证 / 2002 过期 / 2003 无权 / 3001 不存在 / 3002 冲突 / 3003 限流 / 3004 状态冲突 / 5000 服务端。

## 健康检查

| POST | `/api/v1/health` | 服务与数据库状态（同时保留 GET 供探针） |

## 认证 /auth

| POST | `/auth/send-code` | `{email}` | 发送校园邮箱验证码（1 分钟/次，测试环境回显 `data.echoed`） |
| POST | `/auth/register` | `{studentNo, email, code, password, nickname}` | 注册，返回 `accessToken/refreshToken` |
| POST | `/auth/login` | `{identifier, password}` | 学号或邮箱登录 |
| POST | `/auth/refresh` | `{refreshToken}` | 刷新双 token |
| POST | `/auth/me` 🔐 | `{}` | 当前用户信息 |

## 物品 /items

| POST | `/items/create` 🔐 | `{title, description, images?[], location?}` | 发布，初始 `pending_extract`，异步提取后转 `on_sale` |
| POST | `/items/mine` 🔐 | `{page, pageSize}` | 我的物品 |
| POST | `/items/list` | `{page, pageSize, category?}` | 在售列表（可按类别筛选） |
| POST | `/items/detail` | `{id}` | 详情（含发布者昵称/学号） |
| POST | `/items/update` 🔐 | `{id, title?, description?, images?, location?}` | 编辑；描述变更会重置标签并重触发提取 |
| POST | `/items/status` 🔐 | `{id, action: "offline"\|"republish"}` | 下架/重新上架 |
| POST | `/items/upload-image` 🔐 | multipart `file` | jpg/png/webp ≤5MB，返回 `{url: "/uploads/xxx.jpg"}` |

物品状态机：`pending_extract → on_sale ⇄ offline`、`on_sale → handover_pending → handed_over`（交接模块，P4）。

## 需求 /demands

| POST | `/demands/create` 🔐 | `{content}` | 自然语言需求发布，状态 `matching`（P3 接入匹配） |
| POST | `/demands/mine` 🔐 | `{page, pageSize}` | 我的需求 |
| POST | `/demands/detail` 🔐 | `{id}` | 需求详情 |
| POST | `/demands/matches` 🔐 | `{id}` | Top-5 匹配结果（P3） |
| POST | `/demands/feedback` 🔐 | `{id, itemId, type:"irrelevant"}` | 不相关反馈（P3） |
| POST | `/demands/rematch` 🔐 | `{id}` | 重新匹配，限流 1 次/分钟（P3） |

## 交接 /handovers（P4 已实现）

状态机：`confirm`: demand `matching→awaiting_confirm` + item `on_sale→handover_pending`；`accept`: item `→handed_over` + demand `→completed` + 生成交接记录；`reject/cancel/expire`: 全部回滚为 `on_sale`/`matching`。请求 48 小时未处理自动过期（定时扫描 + 惰性检查）。

| POST | `/handovers/confirm` 🔐 | `{demandId, itemId}` | 需求方确认交换。要求：物品在最近一次匹配 Top-5 内、物品 `on_sale`、同需求幂等、同物品互斥 |
| POST | `/handovers/outgoing` 🔐 | `{}` | 我发起的请求（需求方视角） |
| POST | `/handovers/incoming` 🔐 | `{}` | 我收到的请求（物品方视角） |
| POST | `/handovers/decide` 🔐 | `{id, action:"accept"\|"reject"\|"cancel", location?, remark?}` | accept 仅物品方且必填 `location`；reject 仅物品方；cancel 仅需求发起方 |
| POST | `/handovers/records` 🔐 | `{}` | 我的交接记录（含 role: owner/demander） |

## 管理端 /admin（P5 已实现，全部接口需 admin 角色）

| POST | `/admin/tags` | `{}` | 标签词典列表 |
| POST | `/admin/users/status` | `{id, status}` | 封禁/解封用户（不能封管理员） |
| POST | `/admin/tags/update` | `{id, canonicalValue?, aliases?, mergeIntoId?}` | 改规范值/别名/并入条目，自动归一化回写物品标签 |
| POST | `/admin/items/pending-tags` | `{page, pageSize}` | 待人工补标签物品 |
| POST | `/admin/items/fix-tags` | `{id, category?, conditionLevel?, scenarios?, attributes?, summary?}` | 人工修正，tag_status=manual_fixed |
| POST | `/admin/match-logs` | `{page, pageSize, degradedOnly?}` | 匹配日志 |
| POST | `/admin/match-stats` | `{}` | 统计图表数据 |
| POST | `/admin/llm-logs` | `{page, pageSize, scene?}` | LLM 调用日志 |
| POST | `/admin/llm-stats` | `{}` | 按场景聚合（tokens/耗时/成功/降级） |
| POST | `/admin/eval/run` | `{promptVersion, model}` | 触发离线评估（P6） |
| POST | `/admin/eval/results` | `{}` | 评估结果列表（P6） |
