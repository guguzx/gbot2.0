# EVM BOT 问题清单与修复计划

审查日期：2026-02-07  
范围：`api/*`、`src/pages/*`、`src/utils/*`、`App.jsx`

## 1. 目标

本计划用于先修复会导致资金损失、交易失败、权限绕过的高危问题，再处理安全加固与稳定性优化。

---

## 2. 问题清单（按风险排序）

## P0（致命，必须优先）

| ID | 问题 | 位置 | 风险 | 修复方向 |
|---|---|---|---|---|
| P0-1 | 一对多转账 nonce 冲突（并发/未确认时会互相替换） | `src/pages/TransferManager.jsx` | 丢单、替换交易、状态错乱 | 引入可复用 nonce manager（pending nonce）、同地址串行发送或严格 nonce 分配 |
| P0-2 | TransferManager 对非 EIP-1559 链（如 BSC）兼容错误 | `src/pages/TransferManager.jsx` | 交易直接失败 | 按链能力分支：EIP-1559 用 `maxFeePerGas`，传统链用 `gasPrice`，禁止强制 `type:2` |
| P0-3 | NFT 页面存在运行时崩溃路径（`provider` 未定义） | `src/pages/NFTManager.jsx` | 点击即报错，功能不可用 | 统一改为使用 `contextProvider`，清理失效代码路径 |
| P0-4 | 登录/管理接口可重放签名，缺少服务端 nonce 与时效校验 | `api/verify-wallet.js`、`api/admin/*.js`、`src/pages/AdminPanel.jsx` | 权限重放、越权调用 | 后端签名挑战机制（nonce + TTL + 一次性消费），签名消息绑定动作与参数 |
| P0-5 | 私钥加密参数硬编码在前端 | `src/utils/crypto.js` | 本地私钥可被逆向解密 | 前端移除可逆加密方案；改为不落盘私钥或使用用户口令派生（不写死密钥） |

## P1（高风险）

| ID | 问题 | 位置 | 风险 | 修复方向 |
|---|---|---|---|---|
| P1-1 | 白名单管理接口对 Vercel API 调用缺少 `response.ok` 校验 | `api/admin/add-wallet.js`、`api/admin/remove-wallet.js` | 假成功、状态不一致 | 为每次外部 API 调用做状态码检查与错误透传 |
| P1-2 | NFT 查询被硬编码为 ERC721，ERC1155 逻辑未接入 | `src/pages/NFTManager.jsx` | 查询结果错误、功能不完整 | 启用合约类型检测并接通 ERC1155 路径 |
| P1-3 | 批量导入钱包同批次内不去重 | `src/pages/WalletManager.jsx` | 重复钱包导致重复发交易 | 导入前对地址做全量去重（现有+本次） |

## P2（中风险）

| ID | 问题 | 位置 | 风险 | 修复方向 |
|---|---|---|---|---|
| P2-1 | 交易所 API 密钥明文存储 localStorage | `src/pages/BatchWithdraw*.jsx` | 浏览器端泄露风险 | 改为会话态存储、最小化持久化、敏感字段遮罩与清理 |
| P2-2 | 区块浏览器链接固定 Etherscan | `src/pages/TransferManager.jsx`、`src/pages/HexCaller.jsx`、`src/pages/Disperse.jsx` | 多链查看错误 | 根据 `chainId` 动态选择浏览器域名 |

---

## 3. 修复顺序与里程碑

## 阶段 A（立即执行，先保资金安全）
1. 修 `P0-1`：nonce 管理与发送模型（同地址串行 + pending nonce）
2. 修 `P0-2`：EIP-1559/legacy gas 双栈兼容
3. 修 `P0-3`：NFT provider 崩溃路径
4. 修 `P0-4`：鉴权挑战-应答机制（含 admin 动作绑定）

交付标准：  
- BSC/ETH/Base 三链可稳定发送  
- 一对多 50 笔不出现 nonce 冲突  
- 未授权签名重放无法通过后端验证

## 阶段 B（安全加固）
1. 修 `P0-5`：私钥存储方案重构
2. 修 `P1-1`：白名单接口外部调用可靠性
3. 修 `P1-2`：NFT 标准识别与分支完整化
4. 修 `P1-3`：钱包导入去重

交付标准：  
- 前端代码中不存在硬编码私钥解密密钥  
- admin 接口失败场景可正确返回错误  
- ERC721/ERC1155 查询路径可验证

## 阶段 C（可用性与运维）
1. 修 `P2-1`：交易所密钥存储最小化
2. 修 `P2-2`：多链浏览器链接映射

---

## 4. 回归测试清单

## 4.1 转账与 nonce
- 一对多：1 钱包 -> 20 钱包，`waitForConfirm=false/true` 各测一次
- 多对一：20 钱包 -> 1 钱包，批量并发 + 间隔组合
- 重发场景：人为制造 pending 交易，确认不会复用相同 nonce

## 4.2 多链兼容
- ETH（EIP-1559）
- BSC（legacy gasPrice）
- Base（EIP-1559）

## 4.3 鉴权安全
- 同一签名二次提交应失败（重放防护）
- 过期 challenge 提交应失败
- Admin 签名只能用于对应 action + 参数

## 4.4 NFT
- ERC721 查询 + 转移
- ERC1155 查询/转移（最小可用路径）
- provider 断开/切换时不崩溃

---

## 5. 执行方式建议

1. 先单独开分支修阶段 A，并加最小回归脚本（或手工测试记录）
2. 阶段 A 合并后立即回归三链主流程
3. 再进入阶段 B/C，边修边补文档与测试矩阵


## 6. Nonce 专项改进（1转多并发）

### 6.1 设计原则

1. 同一发送地址统一使用 `pending` 初始化 nonce：`getTransactionCount(address, 'pending')`。
2. 每个地址维护本地 `nextNonce` 计数器，初始化一次后只做本地递增分配。
3. 同一地址启用“发送锁 + 有限并发窗口（建议 3~5 笔 in-flight）”，避免无限并发压垮 RPC 和 mempool。
4. 每笔交易都显式带 `nonce`，并维护 `nonce -> txHash -> 状态` 映射。
5. `latest` 不再用于批量发送分配 nonce（仅可用于观测已确认状态）。

### 6.2 pending 与 gas 卡单处理

1. 当低 gas 导致前序 nonce 卡住时，不切回 `latest`，而是走替换交易流程。
2. 超时未确认（例如 30~60s）执行同 nonce 提价替换：
   - EIP-1559 链：提升 `maxFeePerGas` 与 `maxPriorityFeePerGas`（建议 +12%~15%）。
   - Legacy 链：提升 `gasPrice`（建议 +12%~15%）。
3. 需要取消时，发送同 nonce 的自转 0 金额交易（cancel tx）。
4. 常见错误处理：
   - `nonce too low`：刷新 `pending` nonce，重建本地计数器后续发。
   - `replacement underpriced`：继续提价并替换。
   - `already known`：标记为已广播，进入确认跟踪。

### 6.3 恢复与可观测性

1. 持久化关键状态：`nextNonce`、`nonce->txHash`、最后一次 gas 参数。
2. 进程重启后先 reconcile pending 交易，再继续新批次发送。
3. 增加日志字段：`address`、`nonce`、`txHash`、`gas`、`attempt`、`replacementOf`。

### 6.4 验收标准（加入阶段 A）

1. 1转多 50 笔（`waitForConfirm=false`）不出现 nonce 冲突和互相替换异常。
2. 人为构造低 gas 卡单后，系统可自动 replace 并恢复队列。
3. ETH（EIP-1559）与 BSC（Legacy）均可通过整批发送回归测试。
