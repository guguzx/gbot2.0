# 区块链工具集项目说明文档

## 项目概述
本项目是一个基于Web的区块链工具集合，提供钱包管理、批量转账、资产分发、交易所API提币等功能。项目采用React框架开发，使用ethers.js进行区块链交互。

## 项目结构
项目主要由以下核心功能模块组成：

1. 钱包管理模块 (Wallet.jsx)
2. 批量转账模块 (Transfer.jsx)
3. 资产分发模块 (Disperse.jsx)
4. 币安API提币模块 (BatchWithdraw.jsx)
5. OKX API提币模块 (BatchWithdrawOKX.jsx)
6. 智能合约交互模块 (Hex.jsx)
7. 空投工具模块 (Airdrop.jsx)
8. 钱包组合器 (Combinator.jsx)
9. 更新日志模块 (Changelog.jsx)
10. 认证与权限控制模块 (AuthContext.jsx)
11. 通用工具与加密模块 (crypto.js)

## 详细功能说明

### 1. 钱包管理模块 (Wallet.jsx)
- **功能描述**：管理多个ETH钱包的私钥，支持批量导入、导出、分组、余额查询等操作
- **核心功能**：
  - 批量导入私钥（支持文本和文件导入）
  - 批量导出私钥（安全加密导出）
  - 钱包分组管理
  - 钱包余额查询
  - 钱包备注编辑
  - 批量删除钱包
  - 钱包筛选与搜索
  - 最多支持500个钱包管理

### 2. 批量转账模块 (Transfer.jsx)
- **功能描述**：支持ETH和ERC20代币的多种批量转账模式
- **核心功能**：
  - 支持多对一转账（Many-to-One）：多个钱包向同一地址转账
  - 支持一对多转账（One-to-Many）：一个钱包向多个地址转账
  - 支持多对多转账（Many-to-Many）：多个钱包向多个地址转账
  - 代币支持：ETH原生币和所有ERC20代币
  - 自定义代币添加功能
  - Gas费用自定义设置（优先级费、Gas上限）
  - 转账进度实时跟踪
  - 交易日志记录与导出
  - 交易状态监控
  - 自动Nonce管理
  - 批量清空钱包功能

### 3. 资产分发模块 (Disperse.jsx)
- **功能描述**：使用Disperse协议进行资产批量分发
- **核心功能**：
  - 一次交易向多个地址分发ETH或ERC20代币
  - 支持自定义金额分发
  - 支持CSV格式导入分发列表
  - 减低Gas费用开销
  - 分发交易监控

### 4. 币安API提币模块 (BatchWithdraw.jsx)
- **功能描述**：通过币安API进行批量提币操作
- **核心功能**：
  - API密钥安全管理（本地加密存储）
  - 支持所有币安支持的提币币种和网络
  - 批量提币地址管理
  - 提币金额随机化（防检测）
  - 提币操作时间间隔随机化
  - 提币状态实时监控
  - 提币历史记录
  - 账户余额查询

### 5. OKX API提币模块 (BatchWithdrawOKX.jsx)
- **功能描述**：通过OKX API进行批量提币操作
- **核心功能**：
  - OKX API三密钥管理（API Key、Secret Key、Passphrase）
  - 支持所有OKX支持的提币币种和网络
  - 批量提币地址管理
  - 提币金额随机化功能
  - 提币操作时间间隔随机化
  - 提币状态实时监控
  - 子账户之间资金划转功能
  - 账户余额查询

### 6. 智能合约交互模块 (Hex.jsx)
- **功能描述**：与区块链上的智能合约进行交互
- **核心功能**：
  - 支持自定义合约地址和ABI
  - 支持读取合约状态
  - 支持调用合约函数
  - 支持批量合约交互
  - 交互参数自定义
  - 交易状态监控
  - 常用合约模板保存

### 7. 空投工具模块 (Airdrop.jsx)
- **功能描述**：进行代币空投操作
- **核心功能**：
  - 支持ERC20代币空投
  - 批量地址导入
  - 空投数量设置
  - 空投交易监控
  - 空投历史记录

### 8. 钱包组合器 (Combinator.jsx)
- **功能描述**：创建并组合多个钱包
- **核心功能**：
  - 批量生成新钱包
  - 钱包助记词管理
  - 钱包分组功能
  - 导出钱包私钥/地址

### 9. 更新日志模块 (Changelog.jsx)
- **功能描述**：显示应用的更新历史和变更记录
- **核心功能**：
  - 版本变更记录
  - 功能更新说明
  - 重要通知展示

### 10. 认证与权限控制模块 (AuthContext.jsx)
- **功能描述**：管理用户身份验证和访问控制
- **核心功能**：
  - 钱包签名认证
  - 白名单地址验证
  - 会话管理
  - 权限控制
  - 安全退出

### 11. 通用工具与加密模块 (crypto.js)
- **功能描述**：提供加密功能和通用工具函数
- **核心功能**：
  - 私钥加密与解密
  - 数据安全存储
  - 通用工具函数

## 技术栈
- **前端框架**：React
- **路由**：React Router (HashRouter)
- **区块链交互**：ethers.js
- **UI组件**：自定义组件，lucide-react图标
- **状态管理**：React Hooks + Context
- **数据存储**：LocalStorage (加密)
- **API交互**：Fetch API

## 依赖关系
- 核心依赖：React, ethers.js, react-router-dom
- UI依赖：lucide-react
- 加密依赖：crypto-js
- 网络依赖：各大交易所API

## 解耦重构建议
1. **状态管理解耦**：将状态管理从组件中提取，使用单独的状态管理库（如Redux或Zustand）
2. **服务层解耦**：将区块链交互、API调用等逻辑从组件中分离，创建独立服务
3. **UI组件解耦**：将通用UI组件（如模态框、表格、按钮等）提取为可复用组件库
4. **配置分离**：将硬编码的配置项（如RPC URL、合约地址等）提取到配置文件
5. **工具函数分离**：将通用工具函数整合到单独的工具库
6. **钱包管理解耦**：将钱包相关逻辑提取为独立服务
7. **网络层抽象**：创建统一的网络请求层，处理各种API调用

## 安全要点
1. 私钥始终在本地加密存储，不通过网络传输
2. API密钥在本地加密存储
3. 白名单机制确保只有授权用户可以使用应用
4. 所有敏感操作需要用户确认

## 注意事项
1. 项目中包含大量敏感操作，重构时需确保安全机制不被破坏
2. UI交互逻辑复杂，需保持用户体验一致性
3. 区块链交互部分需保证准确性和可靠性
4. 重构过程中需保留所有现有功能，不可遗漏任何功能点

## 建议的重构目录结构

```
src/
├── assets/                        # 静态资源
│   ├── images/                    # 图片资源
│   └── styles/                    # 全局样式
│
├── components/                    # 可复用UI组件
│   ├── common/                    # 通用组件
│   │   ├── Button/               # 按钮组件
│   │   ├── Modal/                # 模态框组件
│   │   ├── Input/                # 输入框组件
│   │   ├── Table/                # 表格组件
│   │   ├── Notification/         # 通知组件
│   │   ├── Logs/                 # 日志展示组件
│   │   └── Card/                 # 卡片组件
│   ├── wallet/                    # 钱包相关组件
│   │   ├── WalletList/           # 钱包列表组件
│   │   ├── WalletSelector/       # 钱包选择器
│   │   ├── WalletImporter/       # 钱包导入组件
│   │   └── WalletDetails/        # 钱包详情组件
│   ├── transaction/               # 交易相关组件
│   │   ├── GasSettings/          # Gas设置组件
│   │   ├── TransactionStatus/    # 交易状态组件
│   │   └── TransactionLogs/      # 交易日志组件
│   └── exchange/                  # 交易所相关组件
│       ├── ApiKeyManager/        # API密钥管理组件
│       ├── WithdrawForm/         # 提币表单组件
│       └── NetworkSelector/      # 网络选择器组件
│
├── config/                        # 配置文件
│   ├── networks.js                # 网络配置
│   ├── contracts.js               # 合约配置
│   ├── tokens.js                  # 代币配置
│   └── constants.js               # 全局常量
│
├── contexts/                      # React Context
│   ├── AuthContext.jsx            # 认证上下文
│   ├── WalletContext.jsx          # 钱包上下文
│   └── NetworkContext.jsx         # 网络上下文
│
├── hooks/                         # 自定义Hooks
│   ├── useWallet.js               # 钱包Hook
│   ├── useTransaction.js          # 交易Hook
│   ├── useContract.js             # 合约Hook
│   ├── useLocalStorage.js         # 本地存储Hook
│   └── useExchange.js             # 交易所API Hook
│
├── pages/                         # 页面组件
│   ├── WalletManager/             # 钱包管理页面
│   ├── Transfer/                  # 转账页面
│   ├── Disperse/                  # 分发页面
│   ├── BatchWithdraw/             # 批量提币页面
│   │   ├── Binance/               # 币安提币页面
│   │   └── OKX/                   # OKX提币页面
│   ├── ContractCaller/            # 合约调用页面
│   ├── Airdrop/                   # 空投页面
│   ├── Combinator/                # 钱包组合器页面
│   ├── Changelog/                 # 更新日志页面
│   └── Settings/                  # 设置页面
│
├── services/                      # 服务层
│   ├── wallet/                    # 钱包服务
│   │   ├── walletManager.js       # 钱包管理
│   │   ├── walletStorage.js       # 钱包存储
│   │   └── walletEncryption.js    # 钱包加密
│   ├── blockchain/                # 区块链服务
│   │   ├── provider.js            # 节点提供者
│   │   ├── transaction.js         # 交易服务
│   │   └── contract.js            # 合约交互
│   ├── exchange/                  # 交易所服务
│   │   ├── binance.js             # 币安API
│   │   └── okx.js                 # OKX API
│   └── storage/                   # 存储服务
│       ├── localStorage.js        # 本地存储
│       └── secureStorage.js       # 安全存储
│
├── store/                         # 状态管理
│   ├── wallet/                    # 钱包状态
│   ├── transaction/               # 交易状态
│   ├── network/                   # 网络状态
│   ├── auth/                      # 认证状态
│   └── exchange/                  # 交易所状态
│
├── utils/                         # 工具函数
│   ├── crypto.js                  # 加密工具
│   ├── formatter.js               # 格式化工具
│   ├── validator.js               # 验证工具
│   ├── constants.js               # 常量定义
│   └── helpers.js                 # 辅助函数
│
├── App.jsx                        # 应用主组件
├── main.jsx                       # 应用入口
├── routes.jsx                     # 路由配置
└── index.css                      # 全局样式
```

## 重构步骤建议

1. **初始设置**：
   - 创建新的目录结构
   - 设置基础配置文件
   - 配置路由系统

2. **通用组件重构**：
   - 提取通用UI组件
   - 实现基础组件库

3. **服务层实现**：
   - 创建钱包服务
   - 创建区块链交互服务
   - 创建交易所API服务

4. **状态管理重构**：
   - 实现状态管理系统
   - 将状态从组件中提取到状态管理

5. **功能模块重构**：
   - 钱包管理模块
   - 转账模块
   - 提币模块
   - 其他功能模块

6. **页面组件重构**：
   - 使用新的服务和组件实现页面
   - 确保功能完整性

7. **测试和优化**：
   - 功能测试
   - 性能优化
   - 用户体验优化