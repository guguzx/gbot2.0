# 生产部署检查清单（EVM BOT）

## 1. 必配环境变量（阻断项）

以下任意缺失，禁止上线：

- `AUTH_CHALLENGE_SECRET`
- `KV_REST_API_URL`
- `KV_REST_API_TOKEN`
- `ADMIN_WALLET`
- `VERCEL_TOKEN`
- `VERCEL_PROJECT_ID`
- `ALLOWED_ORIGINS`（必须是你的正式域名列表，逗号分隔）

说明：

- `AUTH_CHALLENGE_SECRET` 必须是高强度随机字符串（建议 32+ 字节）。
- `KV_REST_API_URL` / `KV_REST_API_TOKEN` 用于 challenge 防重放（多实例安全）。
- `ALLOWED_ORIGINS` 不要留空，不要使用测试域名。

## 2. 白名单策略确认（上线前必须决定）

当前代码可放开白名单（你之前要求的临时策略）。

上线前二选一：

1. 继续放开（高风险，不建议生产）
2. 恢复白名单强校验（建议生产）

## 3. 部署前本地检查

在项目根目录执行：

```bash
npm test
npm run build
```

必须满足：

- 测试全通过
- 构建成功

## 4. 上线后冒烟检查

## 4.1 API

- `POST /api/auth/challenge` 返回 200 且有 `challengeId`
- 同一 challenge 二次提交验证必须失败（防重放）
- `POST /api/verify-wallet` 返回 JSON（不允许空响应）

## 4.2 前端关键流程

- 钱包连接成功
- RPC 连接成功
- 批量转账页面日志顺序正常（最新在上）
- `1转多` 小批量交易无 nonce 冲突
- EIP-1559 链与 legacy 链各测一笔（ETH/BSC）

## 5. 运行期监控

重点关注日志关键词：

- `nonce too low`
- `replacement transaction underpriced`
- `already known`
- `Challenge not found or already used`
- `Challenge expired`

若持续出现 nonce/gas 错误：

1. 降低并发批量
2. 提高 gas bump
3. 检查 RPC 稳定性与链状态

## 6. 回滚预案

- 保留上一个可用部署版本
- 出现资金相关异常时立即停止新任务
- 回滚到上一个稳定版本并重新做冒烟检查

## 7. 运维纪律

- 私钥、交易所 API Key、Secret 不入库
- 生产密钥只放环境变量，不写死到前端
- 每次上线前必须重新执行本清单

