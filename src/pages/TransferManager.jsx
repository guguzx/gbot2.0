import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ethers } from 'ethers';
import { 
  Settings, 
  RefreshCw, 
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Search,
  Check,
  X 
} from 'lucide-react';
import { decryptPrivateKey, getEncryptionPassphrase } from '../utils/crypto';
import RpcModal from '../components/common/RpcModal';
import { safeAdd, isValidAmount, safeFormat } from '../utils/precision';
import { createLogEntry, getLogExactTime, sortLogsByExactTimeDesc } from '../utils/logs';
import { decryptBatchInWorker } from '../utils/cryptoWorkerClient';
import {
  buildGasOverrides,
  estimateGasCost,
  isNonceError,
  isAmbiguousBroadcastError
} from '../utils/evmTx';
import { getTxExplorerUrl } from '../utils/explorer';

const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
];

const CONFIRMED_LOG_KEYWORD = '交易已确认';

const DEFAULT_TOKENS = {
  'Ethereum': {
    ETH: { symbol: 'ETH', address: '', decimals: 18 }
  },
  'BSC': {
    BNB: { symbol: 'BNB', address: '', decimals: 18 }
  },
  'Polygon': {
    MATIC: { symbol: 'MATIC', address: '', decimals: 18 }
  }
};

// Helper function to create signer
const createSigner = (provider, privateKey) => {
  try {
    const decryptedKey = decryptPrivateKey(privateKey);
    return new ethers.Wallet(decryptedKey, provider);
  } catch (err) {
    console.error('Failed to decrypt private key:', err);
    throw new Error('私钥解密失败');
  }
};

// LogPanel Component
const LogPanel = ({ logs, chainId }) => {
  const transactionLogs = sortLogsByExactTimeDesc(logs);

  const formatLogMessage = (log) => {
    return log.message;
  };

  return (
    <div className="bg-white rounded-lg p-4">
      <h3 className="text-lg font-medium text-gray-900 mb-4">交易日志</h3>
      
      <div className="min-h-[100px] border rounded-lg bg-gray-50">
        <div className="overflow-auto max-h-[400px] w-full p-4 space-y-2">
          {transactionLogs.length > 0 ? (
            transactionLogs.map(log => (
              <div
                key={log.id}
                className={`text-sm p-2 rounded ${
                  log.type === 'error' ? 'bg-red-50 text-red-800' :
                  log.type === 'success' ? 'bg-green-50 text-green-800' :
                  log.type === 'warning' ? 'bg-yellow-50 text-yellow-800' :
                  log.type === 'pending' ? 'bg-blue-50 text-blue-800' :
                  'bg-gray-50 text-gray-900'
                }`}
              >
                <span className="text-gray-600 mr-2">[{log.timestamp}]</span>
                {formatLogMessage(log)}
                {log.txHash && (
                  <a 
                    href={getTxExplorerUrl(chainId, log.txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-2 text-blue-600 hover:text-blue-800"
                  >
                    查看交易
                  </a>
                )}
              </div>
            ))
          ) : (
            <div className="flex items-center justify-center h-full text-gray-400">
              暂无日志记录
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const ConfirmationModal = ({ 
  isOpen, 
  onClose, 
  onConfirm, 
  fromWallets, 
  toWallets, 
  amount, 
  tokenInfo, 
  gasSettings,
  transferMode,
  networkName
}) => {
  if (!isOpen) return null;

  const formatWalletAddress = (address) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatGasInfo = () => {
    if (gasSettings.autoGas) {
      return '自动 Gas';
    }
    return `Base Gas: ${gasSettings.baseGas} Gwei
Priority Gas: ${gasSettings.priorityGas} Gwei
Gas Limit: ${gasSettings.gasLimit}`;
  };

  const getTokenSymbol = () => {
    if (tokenInfo.type === 'native') return networkName;
    return tokenInfo.customInfo?.symbol || 'Unknown Token';
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-[600px] max-h-[80vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-medium">确认转账详情</h3>
          <button 
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="font-medium mb-2">转账模式</h4>
            <p>{transferMode === 'oneToMany' ? '一对多转账' : '多对一转账'}</p>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="font-medium mb-2">转出钱包 ({fromWallets.length})</h4>
            <div className="max-h-32 overflow-y-auto">
              {fromWallets.map(wallet => (
                <div key={wallet} className="text-sm font-mono py-1">
                  {formatWalletAddress(wallet)}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="font-medium mb-2">接收钱包 ({toWallets.length})</h4>
            <div className="max-h-32 overflow-y-auto">
              {toWallets.map(wallet => (
                <div key={wallet} className="text-sm font-mono py-1">
                  {formatWalletAddress(wallet)}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg space-y-2">
            <div>
              <span className="font-medium">代币类型: </span>
              <span>{getTokenSymbol()}</span>
            </div>
            <div>
              <span className="font-medium">转账金额: </span>
              <span>{amount} {getTokenSymbol()}</span>
            </div>
            <div>
              <span className="font-medium">Gas 设置:</span>
              <pre className="text-sm mt-1 whitespace-pre-wrap">{formatGasInfo()}</pre>
            </div>
          </div>

          <div className="bg-yellow-50 p-4 rounded-lg">
            <p className="text-yellow-700 text-sm">
              总计将执行 {fromWallets.length * toWallets.length} 笔交易
              {transferMode === 'oneToMany' 
                ? `，从 1 个钱包转出到 ${toWallets.length} 个钱包`
                : `，从 ${fromWallets.length} 个钱包转出到 1 个钱包`}
            </p>
          </div>
        </div>

        <div className="flex justify-end space-x-3 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 border rounded hover:bg-gray-50"
          >
            取消
          </button>
          <button
            onClick={() => {
              onClose();
              // Let modal close render first to avoid blocking feeling on heavy start.
              setTimeout(() => {
                onConfirm();
              }, 0);
            }}
            className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
          >
            确认转账
          </button>
        </div>
      </div>
    </div>
  );
};
const WalletTable = ({ 
  wallets, 
  selectedWallets, 
  onSelectWallet, 
  title, 
  selectedToken, 
  networkName, 
  customTokenInfo,
  singleSelect,
  onQueryBalance,
  onResetNonce,
  isFrom,
  transferMode
}) => {
  const ALL_GROUP = '全部';
  const DEFAULT_GROUP = '默认';

  const groups = React.useMemo(() => {
    const groupSet = new Set([ALL_GROUP, ...wallets.map(w => w.group || DEFAULT_GROUP)]);
    return Array.from(groupSet);
  }, [wallets, ALL_GROUP, DEFAULT_GROUP]);

  const [selectedGroup, setSelectedGroup] = React.useState(ALL_GROUP);

  const filteredWallets = React.useMemo(() => {
    if (selectedGroup === ALL_GROUP) return wallets;
    return wallets.filter(w => (w.group || DEFAULT_GROUP) === selectedGroup);
  }, [wallets, selectedGroup, ALL_GROUP, DEFAULT_GROUP]);

  const shouldEnableGroupSelect = React.useMemo(() => {
    if (transferMode === 'oneToMany') {
      return !isFrom && !singleSelect; 
    } else if (transferMode === 'manyToOne') {
      return isFrom && !singleSelect; 
    }
    return false;
  }, [transferMode, isFrom, singleSelect]);

  const handleGroupSelect = (group) => {
    setSelectedGroup(group);
    if (group === ALL_GROUP) {
      onSelectWallet(new Set());
      return;
    }

    const groupWallets = wallets.filter(w => (w.group || DEFAULT_GROUP) === group);
    const newSelected = new Set(groupWallets.map(w => w.address));
    onSelectWallet(newSelected);
  };

  return (
    <div className="border rounded-lg overflow-hidden">
      <div className="bg-gray-50 px-4 py-2 border-b flex justify-between items-center">
        <h3 className="text-lg font-semibold text-black">{title}</h3>
        <div className="flex space-x-2">
          {shouldEnableGroupSelect && (
            <select
              value={selectedGroup}
              onChange={(e) => handleGroupSelect(e.target.value)}
              className="px-2 py-1 border rounded text-sm"
            >
              {groups.map(group => (
                <option key={group} value={group}>
                  {group === ALL_GROUP ? '选择分组' : group}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={onQueryBalance}
            className="flex items-center px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600"
          >
            <Search className="w-4 h-4 mr-1" />
            查询余额
          </button>
          {isFrom && (
            <button
              onClick={() => {
                const selectedAddresses = Array.from(selectedWallets);
                if (selectedAddresses.length === 1) {
                  onResetNonce(selectedAddresses[0]);
                }
              }}
              disabled={selectedWallets.size !== 1}
              className="flex items-center px-3 py-1 bg-purple-500 text-white rounded hover:bg-purple-600 disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4 mr-1" />
              重置 Nonce
            </button>
          )}
        </div>
      </div>
      <div className="overflow-auto max-h-[400px]">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider w-10">
                {!singleSelect && (
                  <input
                    type="checkbox"
                    onChange={(e) => {
                      const newSelected = new Set();
                      if (e.target.checked) {
                        filteredWallets.forEach(w => newSelected.add(w.address));
                      }
                      onSelectWallet(newSelected);
                    }}
                    checked={selectedWallets.size === filteredWallets.length}
                    className="h-4 w-4 rounded border-gray-300"
                  />
                )}
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider">地址</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider">备注</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider">分组</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider">余额</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredWallets.map(wallet => (
              <tr key={wallet.address} className="hover:bg-gray-50">
                <td className="px-4 py-2 whitespace-nowrap">
                  <input
                    type={singleSelect ? "radio" : "checkbox"}
                    checked={selectedWallets.has(wallet.address)}
                    onChange={() => {
                      const newSelected = new Set(selectedWallets);
                      if (singleSelect) {
                        newSelected.clear();
                        newSelected.add(wallet.address);
                      } else {
                        if (newSelected.has(wallet.address)) {
                          newSelected.delete(wallet.address);
                        } else {
                          newSelected.add(wallet.address);
                        }
                      }
                      onSelectWallet(newSelected);
                    }}
                    className="h-4 w-4 border-gray-300"
                    name={isFrom ? "fromWallet" : "toWallet"}
                  />
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-sm font-mono text-black">
                  {wallet.address}
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-sm text-black">
                  {wallet.note || '-'}
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-sm text-black">
                  {wallet.group || DEFAULT_GROUP}
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-sm text-black">
                  {wallet.balance !== undefined && wallet.balance !== null ? 
                    `${wallet.balance} ${selectedToken === 'native' ? networkName : customTokenInfo?.symbol}` : 
                    <span className="text-gray-500 italic">待刷新</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Nonce manager class
class NonceManager {
  constructor(provider) {
    this.provider = provider;
    this.nonceCache = new Map();
    this.locks = new Map();
  }

  async withLock(address, fn) {
    const previous = this.locks.get(address) || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => next);
    this.locks.set(address, tail);

    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(address) === tail) {
        this.locks.delete(address);
      }
    }
  }

  async initializeNonce(address) {
    return this.withLock(address, async () => {
      const latestNonce = await this.provider.getTransactionCount(address, 'pending');
      this.nonceCache.set(address, latestNonce);
      return latestNonce;
    });
  }

  getNonce(address) {
    return this.nonceCache.get(address);
  }

  async allocateNonce(address) {
    return this.withLock(address, async () => {
      if (this.nonceCache.get(address) === undefined) {
        const latestNonce = await this.provider.getTransactionCount(address, 'pending');
        this.nonceCache.set(address, latestNonce);
      }

      const currentNonce = this.nonceCache.get(address);
      this.nonceCache.set(address, currentNonce + 1);
      return currentNonce;
    });
  }

  async refreshNonce(address) {
    return this.withLock(address, async () => {
      const latestNonce = await this.provider.getTransactionCount(address, 'pending');
      this.nonceCache.set(address, latestNonce);
      return latestNonce;
    });
  }
}

function TransferManager() {
  const [wallets, setWallets] = useState([]);
  const [provider, setProvider] = useState(null);
  const [selectedFromWallets, setSelectedFromWallets] = useState(new Set());
  const [selectedToWallets, setSelectedToWallets] = useState(new Set());
  const [rpcUrl, setRpcUrl] = useState(() => localStorage.getItem('lastRpcUrl') || '');
  const [showRpcModal, setShowRpcModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [networkName, setNetworkName] = useState('');
  const [chainId, setChainId] = useState(1);
  const [selectedToken, setSelectedToken] = useState('native');
  const [customTokenAddress, setCustomTokenAddress] = useState('');
  const [customTokenInfo, setCustomTokenInfo] = useState(null);
  const [amount, setAmount] = useState('');
  const [baseGas, setBaseGas] = useState('');
  const [priorityGas, setPriorityGas] = useState('');
  const [gasLimit, setGasLimit] = useState('21000');
  const [autoGas, setAutoGas] = useState(true);
  const [currentGas, setCurrentGas] = useState({ base: '0', priority: '0', total: '0' });
  const [sendInterval, setSendInterval] = useState('1');
  const [batchSize, setBatchSize] = useState('10');
  const [waitForConfirm, setWaitForConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState([]);
  const [transferMode, setTransferMode] = useState('oneToMany');
  const [progress, setProgress] = useState({ current: 0, total: 0, failed: 0 });
  const [showEthersLogsOnly, setShowEthersLogsOnly] = useState(false);
  const nonceManagerRef = useRef(null);

  const txHashMap = useMemo(() => {
    const hashMap = {};
    logs.forEach(log => {
      if (log.txHash) {
        if (!hashMap[log.txHash]) {
          hashMap[log.txHash] = [];
        }
        hashMap[log.txHash].push(log);
      }
    });
    return hashMap;
  }, [logs]);

  const addLog = (message, type = 'info', txHash = '', category = 'send') => {
    // 过滤不需要展示在 UI 的成功检查类日志
    if (type === 'success' && (
        message.includes('检查通过') ||
        message.includes('成功连接到') ||
        message.includes('余额检查通过') ||
        (category === 'precheck' && !message.includes('失败') && !message.includes('不足'))
      )) {
      // 这些日志只留在控制台，减少 UI 噪音
      console.log(`[过滤日志] ${message}`);
      return;
    }
    
    const log = createLogEntry({
      message,
      type,
      txHash,
      category: category || (
        type === 'error' || 
        type === 'success' || 
        message.includes('成功') || 
        message.includes('完成') || 
        message.includes('确认') ? 
        'response' : 'send'
      )
    });
    setLogs(prev => [log, ...prev]);
  };

  const clearLogs = () => {
    console.log('正在执行日志清除操作...');
    setLogs([]);
  };

  const handleClearAllLogs = () => {
    console.log('用户点击了清除日志按钮');
    clearLogs(); 
  };

  useEffect(() => {
    const loadWallets = () => {
      try {
        const saved = localStorage.getItem('wallets');
        if (saved) {
          setWallets(JSON.parse(saved));
        }
      } catch (err) {
        console.error('Failed to load wallets:', err);
      }
    };
    loadWallets();
  }, []);

  useEffect(() => {
    if (rpcUrl) {
      localStorage.setItem('lastRpcUrl', rpcUrl);
      connectRpc(rpcUrl);
    }
  }, []);

  useEffect(() => {
    if (provider) {
      queryCurrentGas();
      const interval = setInterval(queryCurrentGas, 10000);
      return () => clearInterval(interval);
    }
  }, [provider]);

  useEffect(() => {
    nonceManagerRef.current = provider ? new NonceManager(provider) : null;
  }, [provider]);

  const allocateNonce = useCallback(async (address) => {
    const manager = nonceManagerRef.current;
    if (!manager) {
      return provider.getTransactionCount(address, 'pending');
    }
    return manager.allocateNonce(address);
  }, [provider]);

  const refreshNonceCursor = useCallback(async (address) => {
    const manager = nonceManagerRef.current;
    if (!manager) {
      return provider.getTransactionCount(address, 'pending');
    }
    return manager.refreshNonce(address);
  }, [provider]);

  const handleRpcConnect = async (url, newProvider) => {
    try {
      const network = await newProvider.getNetwork();
      setProvider(newProvider);
      setRpcUrl(url);
      setNetworkName(network.name);
      setChainId(Number(network.chainId || 1));
      localStorage.setItem('lastRpcUrl', url);
      setShowRpcModal(false);
    } catch (err) {
      console.error('RPC 连接失败:', err);
    }
  };

  const queryCurrentGas = async () => {
    if (!provider) return;
    try {
      const feeData = await provider.getFeeData();
      const baseSource = feeData.gasPrice ?? feeData.maxFeePerGas ?? 0n;
      const prioritySource = feeData.maxPriorityFeePerGas ?? 0n;
      const base = ethers.formatUnits(baseSource, 'gwei');
      const priority = ethers.formatUnits(prioritySource, 'gwei');
      const total = safeFormat(safeAdd(base, priority), 2);
      setCurrentGas({ base, priority, total });
    } catch (err) {
      console.error('获取 Gas 价格失败:', err);
    }
  };

  const connectRpc = async (url) => {
    if (!url) {
      setError('请输入 RPC URL');
      return false;
    }

    try {
      const newProvider = new ethers.JsonRpcProvider(url);
      const network = await newProvider.getNetwork();
      setProvider(newProvider);
      setNetworkName(network.name);
      setChainId(Number(network.chainId || 1));
      setRpcUrl(url);
      setShowRpcModal(false);
      console.log(`RPC 连接成功: ${network.name}`);

      const feeData = await newProvider.getFeeData();
      const baseSource = feeData.gasPrice ?? feeData.maxFeePerGas ?? 0n;
      setBaseGas(ethers.formatUnits(baseSource, 'gwei'));
      
      return true;
    } catch (err) {
      console.error('RPC connection error:', err);
      setError('RPC 连接失败');
      addLog(`RPC 连接失败: ${err.message}`, 'error', '', 'response');
      return false;
    }
  };

  const loadCustomToken = async () => {
    if (!provider) {
      setError('请先连接 RPC');
      return;
    }

    if (!customTokenAddress || !ethers.isAddress(customTokenAddress)) {
      setError('无效的代币合约地址');
      return;
    }

    try {
      addLog('正在加载代币信息...', 'pending', '', 'send');
      const contract = new ethers.Contract(
        customTokenAddress,
        ERC20_ABI,
        provider
      );

      const [symbol, decimals] = await Promise.all([
        contract.symbol(),
        contract.decimals()
      ]);

      setCustomTokenInfo({
        symbol,
        decimals,
        address: customTokenAddress
      });
      console.log(`代币加载成功: ${symbol}`);
      setError('');
    } catch (err) {
      setError('无法加载代币信息');
      addLog(`加载代币失败: ${err.message}`, 'error', '', 'response');
      setCustomTokenInfo(null);
    }
  };

  const queryBalance = async (addresses) => {
    if (!provider) {
      setError('请先连接 RPC');
      return;
    }

    if (selectedToken === 'custom' && !customTokenInfo) {
      setError('请先加载自定义代币信息');
      return;
    }

    setIsLoading(true);
    
    const initialLog = createLogEntry({
      message: `正在查询 ${addresses.length} 个钱包余额...`,
      type: 'pending',
      txHash: '',
      category: 'send'
    });
    const logId = initialLog.id;
    
    setLogs(prev => [initialLog, ...prev]);
    
    try {
      const updatedWallets = await Promise.all(
        wallets.map(async (wallet) => {
          if (!addresses.includes(wallet.address)) {
            return wallet;
          }
          let balance;
          if (selectedToken === 'native') {
            balance = await provider.getBalance(wallet.address);
            balance = ethers.formatEther(balance);
          } else if (selectedToken === 'custom' && customTokenInfo) {
            const contract = new ethers.Contract(
              customTokenAddress,
              ERC20_ABI,
              provider
            );
            balance = await contract.balanceOf(wallet.address);
            balance = ethers.formatUnits(balance, customTokenInfo.decimals);
          }
          return { ...wallet, balance };
        })
      );
      setWallets(updatedWallets);
      console.log(`余额查询完成，已更新 ${addresses.length} 个钱包`);
      setLogs(prev => prev.filter(log => log.id !== logId));
    } catch (err) {
      setError('查询余额失败');
      updateLog(logId, `查询余额失败: ${err.message}`, 'error', 'response');
    }
    setIsLoading(false);
  };

  const resetNonce = async (address) => {
    if (!provider) {
      setError('请先连接 RPC');
      return;
    }

    try {
      setIsLoading(true);

      const shortAddr = `${address.slice(0, 6)}...${address.slice(-4)}`;
      const initialLog = createLogEntry({
        message: `正在处理 Nonce 重置 [${shortAddr}]...`,
        type: 'pending',
        txHash: '',
        category: 'send'
      });
      const logId = initialLog.id;

      setLogs(prev => [initialLog, ...prev]);

      const wallet = wallets.find(w => w.address === address);
      if (!wallet) throw new Error('找不到钱包');

      const signer = createSigner(provider, wallet.privateKey);
      const [latestNonce, pendingNonce] = await Promise.all([
        provider.getTransactionCount(address, 'latest'),
        provider.getTransactionCount(address, 'pending')
      ]);

      if (pendingNonce <= latestNonce) {
        updateLog(
          logId,
          `未检测到待处理交易 [${shortAddr}]（latest=${latestNonce}, pending=${pendingNonce}）`,
          'warning',
          'response'
        );
        await refreshNonceCursor(address);
        return;
      }

      const feeData = await provider.getFeeData();
      const overrides = buildGasOverrides({
        feeData,
        autoGas: true,
        gasLimit: 21000n,
        defaultGasLimit: 21000n,
        autoBumpBps: 8000
      });

      const tx = await signer.sendTransaction({
        to: address,
        value: 0n,
        nonce: latestNonce,
        ...overrides
      });

      updateLog(logId, `Nonce 重置交易已发送 [${shortAddr}] (nonce=${latestNonce})`, 'success', 'send');
      setLogs(prev => prev.map(log => 
        log.id === logId ? { ...log, txHash: tx.hash } : log
      ));

      await tx.wait();
      await refreshNonceCursor(address);
      updateLog(logId, `Nonce 重置成功 [${shortAddr}]`, 'success', 'response');
    } catch (err) {
      const shortAddr = address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '未知钱包';
      addLog(`Nonce 重置失败 [${shortAddr}]: ${err.message}`, 'error', '', 'response');
    } finally {
      setIsLoading(false);
    }
  };

  const executeManyToOne = async (toAddress, fromWallets, gasSettings) => {
    console.log('执行多对一转账前，检查日志状态');
    
    const batchCount = parseInt(batchSize) || 10;
    const totalWallets = fromWallets.length;
    const passphrase = getEncryptionPassphrase();
    
    setProgress({ current: 0, total: totalWallets, failed: 0 });
    addLog(`开始处理 ${totalWallets} 个钱包的转账`, 'info', '', 'send');

    const walletData = fromWallets.map(wallet => {
      if (!wallet?.privateKey) {
        throw new Error(`钱包缺少私钥: ${wallet?.address || 'unknown'}`);
      }
      return { wallet };
    });

    for (let i = 0; i < walletData.length; i += batchCount) {
      const batch = walletData.slice(i, i + batchCount);
      addLog(`开始处理第 ${Math.floor(i / batchCount) + 1} 批，共 ${batch.length} 个钱包`, 'info', '', 'send');
      
      try {
        const batchFeeData = await provider.getFeeData();
        const decryptItems = batch.map(({ wallet }) => ({
          id: wallet.address,
          encryptedKey: wallet.privateKey
        }));
        const decryptResults = await decryptBatchInWorker(decryptItems, passphrase);
        const keyByAddress = new Map(
          decryptResults
            .filter(item => item.ok)
            .map(item => [item.id, item.privateKey])
        );

        decryptResults
          .filter(item => !item.ok)
          .forEach(item => {
            const walletInfo = `${item.id.slice(0, 6)}...${item.id.slice(-4)}`;
            addLog(`${walletInfo} - 私钥解密失败: ${item.error}`, 'error', '', 'response');
            setProgress(prev => ({ ...prev, failed: prev.failed + 1 }));
          });

        const preparedBatch = [];
        for (let j = 0; j < batch.length; j++) {
          const wallet = batch[j].wallet;
          const privateKey = keyByAddress.get(wallet.address);
          if (!privateKey) continue;
          preparedBatch.push({
            wallet,
            signer: new ethers.Wallet(privateKey, provider)
          });
          // Yield periodically to keep UI responsive while decrypting keys.
          if (j % 12 === 11) {
            await new Promise(resolve => setTimeout(resolve, 0));
          }
        }

        const promises = preparedBatch.map(({ signer }) =>
          sendTransaction(signer, toAddress, gasSettings, batchFeeData)
        );

        const results = await Promise.allSettled(promises);

        results.forEach((result, index) => {
          const walletAddress = preparedBatch[index].wallet.address;
          if (result.status === 'fulfilled') {
            if (result.value.success) {
              setProgress(prev => ({ ...prev, current: prev.current + 1 }));
            } else {
              setProgress(prev => ({ ...prev, failed: prev.failed + 1 }));
              addLog(`钱包 ${walletAddress} 转账失败: ${result.value.error}`, 'error', '', 'response');
            }
          } else {
            setProgress(prev => ({ ...prev, failed: prev.failed + 1 }));
            addLog(`钱包 ${walletAddress} 转账异常: ${result.reason}`, 'error', '', 'response');
          }
        });

        if (i + batchCount < walletData.length) {
          const intervalMs = (parseInt(sendInterval) || 0) * 1000;
          if (intervalMs > 0) {
            addLog(`等待 ${sendInterval} 秒后处理下一批...`, 'info', '', 'send');
            await new Promise(resolve => setTimeout(resolve, intervalMs));
          }
        }
      } catch (err) {
        console.error('Batch processing error:', err);
        addLog(`批次处理失败: ${err.message}`, 'error', '', 'response');
      }
    }

    addLog('所有批次处理完成', 'success', '', 'response');
  };

  const updateLog = (logId, newMessage, newType = 'info', newCategory = null) => {
    setLogs(prev => 
      prev.map(log => {
        if (log.id === logId) {
          return {
            ...log,
            message: newMessage,
            type: newType,
            category: newCategory || log.category
          };
        }
        return log;
      })
    );
  };

  const sendTransaction = async (signer, toAddress, gasSettings, sharedFeeData = null) => {
    const fromAddress = await signer.getAddress();
    const shortFromAddr = `${fromAddress.slice(0, 6)}...${fromAddress.slice(-4)}`;
    
    const initialLog = createLogEntry({
      message: `交易发送中 [${shortFromAddr}]`,
      type: 'pending',
      txHash: '',
      category: 'send'
    });
    const logId = initialLog.id;
    
    setLogs(prev => [initialLog, ...prev]);
    
    try {
      const feeData = sharedFeeData || await provider.getFeeData();
      const defaultGasLimit = selectedToken === 'native' ? 21000n : 100000n;
      const resolvedGasLimit = gasSettings?.gasLimit ?? defaultGasLimit;
      const gasOverrides = buildGasOverrides({
        feeData,
        autoGas,
        baseGas,
        priorityGas,
        gasLimit: resolvedGasLimit,
        defaultGasLimit
      });
      const estimatedGasFee = estimateGasCost({
        gasLimit: gasOverrides.gasLimit,
        overrides: gasOverrides,
        feeData
      });

      // 1. 先检查余额是否足够
      if (selectedToken === 'native') {
        const balance = await provider.getBalance(fromAddress);
        const requiredAmount = ethers.parseEther(amount);

        if (balance < (requiredAmount + estimatedGasFee)) {
          const shortfall = ethers.formatEther(requiredAmount + estimatedGasFee - balance);
          updateLog(
            logId,
            `余额不足 [${shortFromAddr}]: 需要 ${ethers.formatEther(requiredAmount)} ${networkName} + Gas，当前 ${ethers.formatEther(balance)} ${networkName}，差额 ${shortfall} ${networkName}`,
            'error',
            'response'
          );
          return { success: false, error: `余额不足，差额 ${shortfall} ${networkName}`, address: fromAddress };
        }
      } else if (selectedToken === 'custom' && customTokenInfo) {
        const contract = new ethers.Contract(customTokenAddress, ERC20_ABI, provider);
        const balance = await contract.balanceOf(fromAddress);
        const requiredAmount = ethers.parseUnits(amount, customTokenInfo.decimals);

        if (balance < requiredAmount) {
          const shortfall = ethers.formatUnits(requiredAmount - balance, customTokenInfo.decimals);
          updateLog(
            logId,
            `代币余额不足 [${shortFromAddr}]: 需要 ${amount} ${customTokenInfo.symbol}，当前 ${ethers.formatUnits(balance, customTokenInfo.decimals)} ${customTokenInfo.symbol}，差额 ${shortfall} ${customTokenInfo.symbol}`,
            'error',
            'response'
          );
          return { success: false, error: `代币余额不足，差额 ${shortfall} ${customTokenInfo.symbol}`, address: fromAddress };
        }

        const ethBalance = await provider.getBalance(fromAddress);
        if (ethBalance < estimatedGasFee) {
          updateLog(
            logId,
            `ETH 不足以支付 Gas [${shortFromAddr}]: 预估 Gas ${ethers.formatEther(estimatedGasFee)} ETH，当前 ETH ${ethers.formatEther(ethBalance)} ETH`,
            'error',
            'response'
          );
          return { success: false, error: `ETH 不足以支付 Gas，约需 ${ethers.formatEther(estimatedGasFee)} ETH`, address: fromAddress };
        }
      }
      
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const nonce = await allocateNonce(fromAddress);
          const txRequest = {
            to: toAddress,
            nonce,
            ...gasOverrides
          };

          if (selectedToken === 'native') {
            txRequest.value = ethers.parseEther(amount);
            const tx = await signer.sendTransaction(txRequest);

            updateLog(logId, `原生代币交易已发送 [${shortFromAddr}]`, 'success', 'send');
            setLogs(prev => prev.map(log =>
              log.id === logId ? { ...log, txHash: tx.hash } : log
            ));

            if (waitForConfirm) {
              await tx.wait();
              updateLog(logId, `${CONFIRMED_LOG_KEYWORD} [${shortFromAddr}]`, 'success', 'response');
            }

            return { success: true, hash: tx.hash, address: fromAddress };
          }

          const contract = new ethers.Contract(customTokenAddress, ERC20_ABI, signer);
          const contractOverrides = { nonce, ...gasOverrides };
          const tx = await contract.transfer(
            toAddress,
            ethers.parseUnits(amount, customTokenInfo.decimals),
            contractOverrides
          );

          updateLog(logId, `代币交易已发送 [${shortFromAddr}]`, 'success', 'send');
          setLogs(prev => prev.map(log =>
            log.id === logId ? { ...log, txHash: tx.hash } : log
          ));

          if (waitForConfirm) {
            await tx.wait();
            updateLog(logId, `${CONFIRMED_LOG_KEYWORD} [${shortFromAddr}]`, 'success', 'response');
          }

          return { success: true, hash: tx.hash, address: fromAddress };
        } catch (attemptError) {
          const attemptErrorMessage = attemptError?.shortMessage
            || attemptError?.reason
            || attemptError?.info?.error?.message
            || attemptError?.message
            || '';
          if (isAmbiguousBroadcastError(attemptErrorMessage)) {
            throw new Error('交易可能已进入内存池（already known/underpriced），为避免重复转账已停止自动重试，请先在浏览器确认该地址最近交易。');
          }
          if (isNonceError(attemptErrorMessage) && attempt === 0) {
            await refreshNonceCursor(fromAddress);
            addLog(`检测到 Nonce 冲突，已刷新并重试 [${shortFromAddr}]`, 'warning', '', 'response');
            continue;
          }
          throw attemptError;
        }
      }
      throw new Error('交易重试后仍失败');
    } catch (err) {
      console.error('Transaction failed:', err);
      
      let errorMessage = err?.shortMessage
        || err?.reason
        || err?.info?.error?.message
        || err?.message
        || String(err);
      const normalizedErrorMessage = String(errorMessage).toLowerCase();
      
      // Normalize common error types
      if (normalizedErrorMessage.includes('insufficient funds') || normalizedErrorMessage.includes('exceeds balance')) {
        errorMessage = '余额不足，无法支付转账金额和 Gas 费用';
      } else if (isAmbiguousBroadcastError(normalizedErrorMessage)) {
        errorMessage = '交易可能已广播到内存池（already known/underpriced），已停止自动重试。请先检查区块浏览器再决定是否重发。';
      } else if (normalizedErrorMessage.includes('nonce') || normalizedErrorMessage.includes('transaction already exists')) {
        errorMessage = 'Nonce 错误，可能需要重置该钱包 nonce';
      } else if (normalizedErrorMessage.includes('gas price') || normalizedErrorMessage.includes('fee') || normalizedErrorMessage.includes('maxfeepergas')) {
        errorMessage = 'Gas 设置错误（gas price / fee / maxFeePerGas）';
      } else if (normalizedErrorMessage.includes('underpriced') || normalizedErrorMessage.includes('replacement fee too low')) {
        errorMessage = 'Gas 价格过低，无法替换已有交易';
      } else if (normalizedErrorMessage.includes('execution reverted')) {
        if (normalizedErrorMessage.includes('erc20')) {
          errorMessage = 'ERC20 执行失败，请检查代币合约配置或授权状态';
        } else {
          errorMessage = '交易执行被合约回滚';
        }
      }
      
      updateLog(logId, `交易失败 [${shortFromAddr}]: ${errorMessage}`, 'error', 'response');
      try {
        await refreshNonceCursor(fromAddress);
      } catch (refreshError) {
        console.error(`刷新 nonce 游标失败 [${shortFromAddr}]:`, refreshError);
      }
      return { success: false, error: errorMessage, address: fromAddress };
    }
  };

  const handleTransferClick = () => {
    if (!provider || !amount) {
      setError('请检查输入参数');
      return;
    }

    if (transferMode === 'oneToMany' && selectedFromWallets.size !== 1) {
      setError('一对多模式下必须选择一个转出钱包');
      return;
    }

    if (transferMode === 'oneToMany' && selectedToWallets.size === 0) {
      setError('一对多模式下至少选择一个接收钱包');
      return;
    }

    if (transferMode === 'manyToOne' && selectedToWallets.size !== 1) {
      setError('多对一模式下必须选择一个接收钱包');
      return;
    }

    if (transferMode === 'manyToOne' && selectedFromWallets.size === 0) {
      setError('多对一模式下至少选择一个转出钱包');
      return;
    }

    // 通过确认弹窗二次确认，避免误操作直接发交易
    setShowConfirmModal(true);
  };

  const executeTransfer = async () => {
    setIsLoading(true);
    setError('');
    setProgress({ current: 0, total: 0, failed: 0 });

    try {
      console.log('开始执行转账预检...');
      
      if (transferMode === 'oneToMany' && selectedFromWallets.size !== 1) {
        throw new Error('一对多模式下必须选择一个转出钱包');
      }
      if (transferMode === 'oneToMany' && selectedToWallets.size === 0) {
        throw new Error('一对多模式下至少选择一个接收钱包');
      }
      if (transferMode === 'manyToOne' && selectedToWallets.size !== 1) {
        throw new Error('多对一模式下必须选择一个接收钱包');
      }
      if (transferMode === 'manyToOne' && selectedFromWallets.size === 0) {
        throw new Error('多对一模式下至少选择一个转出钱包');
      }
      console.log('钱包选择检查通过');

      if (!isValidAmount(amount)) {
        throw new Error('请输入有效的转账金额');
      }
      console.log('转账金额检查通过');

      if (selectedToken === 'custom') {
        if (!customTokenAddress || !ethers.isAddress(customTokenAddress)) {
          throw new Error('请输入有效的自定义代币地址');
        }
        if (!customTokenInfo) {
          throw new Error('请先加载自定义代币信息');
        }
      }

      if (!autoGas) {
        if (!isValidAmount(baseGas) || !isValidAmount(priorityGas)) {
          throw new Error('请输入有效的 Gas 设置');
        }
        if (!gasLimit || isNaN(parseInt(gasLimit)) || parseInt(gasLimit) < 21000) {
          throw new Error('Gas 限制必须至少为 21000');
        }
      }
      console.log('Gas 设置检查通过');

      addLog('开始执行转账交易...', 'info', '', 'send');

      const gasSettings = {
        maxFeePerGas: autoGas ? undefined : ethers.parseUnits(
          safeAdd(baseGas, priorityGas),
          'gwei'
        ),
        maxPriorityFeePerGas: autoGas ? undefined : ethers.parseUnits(priorityGas, 'gwei'),
        gasLimit: autoGas ? undefined : BigInt(gasLimit)  
      };

      if (transferMode === 'oneToMany') {
        const fromAddress = Array.from(selectedFromWallets)[0];
        const fromWallet = wallets.find(w => w.address === fromAddress);
        if (!fromWallet) {
          throw new Error(`找不到转出钱包: ${fromAddress}`);
        }
        
        const signer = createSigner(provider, fromWallet.privateKey);
        
        if (selectedToken === 'native') {
          const balance = await provider.getBalance(fromAddress);
          const requiredAmount = ethers.parseEther(amount) * BigInt(selectedToWallets.size);
          const feeData = await provider.getFeeData();
          const perTxOverrides = buildGasOverrides({
            feeData,
            autoGas,
            baseGas,
            priorityGas,
            gasLimit: gasSettings.gasLimit || 21000n,
            defaultGasLimit: 21000n
          });
          const estimatedGasFee = estimateGasCost({
            gasLimit: perTxOverrides.gasLimit,
            overrides: perTxOverrides,
            feeData
          }) * BigInt(selectedToWallets.size);
          
          const totalRequired = requiredAmount + estimatedGasFee;
          if (balance < totalRequired) {
            const shortfall = ethers.formatEther(totalRequired - balance);
            addLog(
              `余额检查失败: 总共需要 ${ethers.formatEther(requiredAmount)} ${networkName} + 约 ${ethers.formatEther(estimatedGasFee)} ${networkName} Gas，当前余额 ${ethers.formatEther(balance)} ${networkName}，差额 ${shortfall} ${networkName}`,
              'error',
              '',
              'precheck'
            );
            throw new Error(`转出钱包余额不足，差额 ${shortfall} ${networkName}`);
          }
          
          console.log(`余额检查通过: 当前余额 ${ethers.formatEther(balance)} ${networkName}，需要 ${ethers.formatEther(totalRequired)} ${networkName}`);
        } else if (selectedToken === 'custom' && customTokenInfo) {
          const contract = new ethers.Contract(customTokenAddress, ERC20_ABI, provider);
          const tokenBalance = await contract.balanceOf(fromAddress);
          const requiredTokens = ethers.parseUnits(amount, customTokenInfo.decimals) * BigInt(selectedToWallets.size);
          
          if (tokenBalance < requiredTokens) {
            const shortfall = ethers.formatUnits(requiredTokens - tokenBalance, customTokenInfo.decimals);
            addLog(
              `代币余额检查失败: 需要 ${ethers.formatUnits(requiredTokens, customTokenInfo.decimals)} ${customTokenInfo.symbol}，当前余额 ${ethers.formatUnits(tokenBalance, customTokenInfo.decimals)} ${customTokenInfo.symbol}，差额 ${shortfall} ${customTokenInfo.symbol}`,
              'error',
              '',
              'precheck'
            );
            throw new Error(`代币余额不足，差额 ${shortfall} ${customTokenInfo.symbol}`);
          }
          
          const ethBalance = await provider.getBalance(fromAddress);
          const feeData = await provider.getFeeData();
          const perTxOverrides = buildGasOverrides({
            feeData,
            autoGas,
            baseGas,
            priorityGas,
            gasLimit: gasSettings.gasLimit || 100000n,
            defaultGasLimit: 100000n
          });
          const estimatedGasFee = estimateGasCost({
            gasLimit: perTxOverrides.gasLimit,
            overrides: perTxOverrides,
            feeData
          }) * BigInt(selectedToWallets.size);
          
          if (ethBalance < estimatedGasFee) {
            const shortfall = ethers.formatEther(estimatedGasFee - ethBalance);
            addLog(
              `ETH 余额检查失败: 需要约 ${ethers.formatEther(estimatedGasFee)} ETH 支付 Gas，当前余额 ${ethers.formatEther(ethBalance)} ETH，差额 ${shortfall} ETH`,
              'error',
              '',
              'precheck'
            );
            throw new Error(`ETH 余额不足以支付 Gas，差额 ${shortfall} ETH`);
          }
          
          console.log(`余额检查通过: 当前代币余额 ${ethers.formatUnits(tokenBalance, customTokenInfo.decimals)} ${customTokenInfo.symbol}，ETH 余额 ${ethers.formatEther(ethBalance)} ETH`);
        }
        
        const toAddresses = Array.from(selectedToWallets);
        setProgress({ current: 0, total: toAddresses.length, failed: 0 });
        
        const sharedFeeData = await provider.getFeeData();
        for (const toAddress of toAddresses) {
          const result = await sendTransaction(signer, toAddress, gasSettings, sharedFeeData);
          
          // Update progress
          if (result.success) {
            setProgress(prev => ({ ...prev, current: prev.current + 1 }));
          } else {
            setProgress(prev => ({ ...prev, failed: prev.failed + 1 }));
          }
          
          if (toAddresses.indexOf(toAddress) < toAddresses.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        }
      } else {
        const toAddress = Array.from(selectedToWallets)[0];
        const fromAddresses = Array.from(selectedFromWallets);
        const fromWallets = fromAddresses.map(addr => 
          wallets.find(w => w.address === addr)
        );

        if (fromWallets.some((wallet) => !wallet)) {
          throw new Error('部分转出钱包不存在，请重新选择');
        }

        await executeManyToOne(toAddress, fromWallets, gasSettings);
      }
      
      addLog('所有交易处理完成', 'success', '', 'response');
      await queryBalance(wallets.map(w => w.address));
      
    } catch (err) {
      setError(`转账失败: ${err.message}`);
      addLog(`交易过程终止: ${err.message}`, 'error', '', 'response');
    }
    
    setIsLoading(false);
    setShowConfirmModal(false);
  };

  const forceRefresh = useCallback(async () => {
    try {
      console.log('TransferManager: 强制刷新开始');
      
      const rpcUrl = localStorage.getItem('lastRpcUrl');
      if (!rpcUrl) {
        console.log('TransferManager: 没有找到 RPC URL，无法刷新');
        return;
      }
      
      // Reconnect RPC
      console.log('TransferManager: 重新初始化 provider');
      try {
        await connectRpc(rpcUrl);
        console.log('TransferManager: Provider 重新初始化成功');
      } catch (err) {
        console.error('TransferManager: Provider 重新初始化失败', err);
        return;
      }
      
      const txHashes = Object.keys(txHashMap);
      if (txHashes.length === 0) {
        console.log('TransferManager: 没有找到交易哈希');
        return;
      }
      
      console.log(`TransferManager: 找到 ${txHashes.length} 个交易哈希需要检查`);
    } catch (error) {
      console.error('TransferManager: 强制刷新失败:', error);
    } 
  }, [connectRpc, txHashMap]);

  const executeEmptyWallets = async () => {
    // 确保日志状态处于健康状态
    console.log('执行清空钱包前，检查日志状态...');
    
    if (!provider || selectedFromWallets.size === 0 || selectedToWallets.size !== 1) {
      setError('请先选择转出钱包和单个接收钱包');
      return;
    }

    if (selectedToken !== 'native') {
      setError('清空钱包当前仅支持原生代币');
      addLog('清空钱包失败: 当前仅支持原生代币模式', 'error', '', 'response');
      return;
    }
    
    try {
      if (!window.confirm('确定要清空所选钱包吗？此操作将把所有钱包的余额（预留Gas费）转入接收钱包。')) {
        return;
      }
      
      setIsLoading(true);
      setError('');
      setProgress({ current: 0, total: selectedFromWallets.size, failed: 0 });
      addLog('开始执行清空钱包操作...', 'info', '', 'send');

      const toAddress = Array.from(selectedToWallets)[0];
      
      const fromAddresses = Array.from(selectedFromWallets);
      const totalWallets = fromAddresses.length;
      
      addLog(`准备清空 ${totalWallets} 个钱包到地址: ${toAddress.slice(0, 6)}...${toAddress.slice(-4)}`, 'info', '', 'precheck');
      
      const batchCount = parseInt(batchSize) || 10;
      let totalSucceeded = 0;
      let totalFailed = 0;
      
      for (let i = 0; i < fromAddresses.length; i += batchCount) {
        const batch = fromAddresses.slice(i, i + batchCount);
        addLog(`开始处理第 ${Math.floor(i / batchCount) + 1} 批，共 ${batch.length} 个钱包`, 'info', '', 'send');
        
        const promises = batch.map(async (address) => {
          try {
            const wallet = wallets.find(w => w.address === address);
            if (!wallet) throw new Error(`找不到钱包: ${address}`);
            
            const signer = createSigner(provider, wallet.privateKey);
            const shortAddr = `${address.slice(0, 6)}...${address.slice(-4)}`;
            
            const initialLog = createLogEntry({
              message: `清空钱包准备中 [${shortAddr}]`,
              type: 'pending',
              txHash: '',
              category: 'send'
            });
            const logId = initialLog.id;
            
            setLogs(prev => [initialLog, ...prev]);
            
            if (selectedToken === 'native') {
              // Fetch wallet balance
              const balance = await provider.getBalance(address);
              
              // 使用与实际发送一致的 gas 参数来估算预留
              const feeData = await provider.getFeeData();
              const gasLimit = BigInt(21000); // Base transfer gas limit
              const gasOverrides = buildGasOverrides({
                feeData,
                autoGas,
                baseGas,
                priorityGas,
                gasLimit,
                defaultGasLimit: 21000n,
                autoBumpBps: 1500
              });
              const estimatedGasFee = estimateGasCost({
                gasLimit,
                overrides: gasOverrides,
                feeData
              });
              
              const safetyBuffer = ethers.parseEther("0.0002");
              const totalGasReserve = estimatedGasFee + safetyBuffer;
              
              addLog(`钱包 ${address.slice(0, 6)}...${address.slice(-4)} 分析:
                余额: ${ethers.formatEther(balance)} ETH
                预估Gas: ${ethers.formatEther(estimatedGasFee)} ETH
                固定边际: ${ethers.formatEther(safetyBuffer)} ETH
                总预留: ${ethers.formatEther(totalGasReserve)} ETH`,
                'info', '', 'precheck');
              
              if (balance <= totalGasReserve) {
                addLog(`钱包 ${address.slice(0, 6)}...${address.slice(-4)} 余额不足以支付 Gas 费用 (需预留: ${ethers.formatEther(totalGasReserve)} ETH)，跳过`, 'warning', '', 'response');
                return { success: false, error: '余额不足以支付Gas', address };
              }
              
              const amountToSend = balance - totalGasReserve;
              
              if (amountToSend < ethers.parseEther("0.000001")) {
                addLog(`钱包 ${address.slice(0, 6)}...${address.slice(-4)} 可转出金额过小 (${ethers.formatEther(amountToSend)} ETH)，不值得转账`, 'warning', '', 'response');
                return { success: false, error: '可转出金额过小', address };
              }
              
              const txTotalCost = amountToSend + estimatedGasFee;
              if (txTotalCost > balance) {
                addLog(`钱包 ${address.slice(0, 6)}...${address.slice(-4)} 交易总成本超出余额，计算有误`, 'error', '', 'response');
                return { success: false, error: '交易总成本超出余额', address };
              }
              
              const txRequest = {
                to: toAddress,
                value: amountToSend, 
                gasLimit: gasLimit
              };
              
              Object.assign(txRequest, gasOverrides);
              
              // 发送前记录详细信息
              addLog(`准备发送清空交易 [${address.slice(0, 6)}...${address.slice(-4)}] 金额: ${ethers.formatEther(amountToSend)} ETH`, 'info', '', 'send');
              
              const tx = await signer.sendTransaction(txRequest);
              
              addLog(`清空交易已发送 [${address.slice(0, 6)}...${address.slice(-4)}] 金额: ${ethers.formatEther(amountToSend)} ETH`, 'success', tx.hash, 'send');
              
              if (waitForConfirm) {
                await tx.wait();
                addLog(`${CONFIRMED_LOG_KEYWORD} [${address.slice(0, 6)}...${address.slice(-4)}]`, 'success', tx.hash, 'response');
              }
              
              return { success: true, hash: tx.hash, address };
              
            } else if (selectedToken === 'custom' && customTokenInfo) {
              // ...implementation omitted...
            }
            
            return { success: false, error: '不支持的代币类型', address };
            
          } catch (err) {
            console.error(`清空钱包失败 [${address}]:`, err);
            let errorMsg = err.message;
            if (err.info && err.info.error) {
              errorMsg = `${err.info.error.message}`;
            }
            addLog(`清空钱包失败 [${address.slice(0, 6)}...${address.slice(-4)}]: ${errorMsg}`, 'error', '', 'response');
            return { success: false, error: errorMsg, address };
          }
        });
        
        const results = await Promise.allSettled(promises);
        
        let batchSucceeded = 0;
        let batchFailed = 0;

        results.forEach((result, idx) => {
          if (result.status === 'fulfilled' && result.value?.success) {
            batchSucceeded += 1;
          } else {
            batchFailed += 1;
            if (result.status === 'rejected') {
              const failedAddress = batch[idx] || 'unknown';
              addLog(`清空钱包异常 [${failedAddress.slice(0, 6)}...${failedAddress.slice(-4)}]: ${result.reason?.message || String(result.reason)}`, 'error', '', 'response');
            }
          }
        });

        totalSucceeded += batchSucceeded;
        totalFailed += batchFailed;
        setProgress({
          current: totalSucceeded,
          total: totalWallets,
          failed: totalFailed
        });
      }
      
      if (totalFailed > 0) {
        addLog(`清空钱包执行完成：成功 ${totalSucceeded}，失败 ${totalFailed}`, 'warning', '', 'response');
      } else {
        addLog(`所有钱包清空操作完成，共成功 ${totalSucceeded}`, 'success', '', 'response');
      }
      await queryBalance(wallets.map(w => w.address));
      
    } catch (err) {
      console.error('清空钱包操作失败:', err);
      setError(`清空钱包操作失败: ${err.message}`);
      addLog(`清空钱包操作失败: ${err.message}`, 'error', '', 'response');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6 text-black">
      {/* 顶部标题与 RPC 状态 */}
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold">批量转账</h2>
        <div className="flex items-center space-x-2">
          <span>
            {rpcUrl ? (
              <span className="flex items-center">
                当前网络: {networkName}
                <CheckCircle2 className="w-4 h-4 ml-1 text-green-500" />
              </span>
            ) : '未连接'}
          </span>
          <button
            onClick={() => setShowRpcModal(true)}
            className="flex items-center px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
          >
            <Settings className="w-4 h-4 mr-2" />
            RPC 设置
          </button>
        </div>
      </div>

      {/* 错误提示 */}
      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
          {error}
        </div>
      )}

      {/* 转账模式选择 */}
      <div className="mb-4">
        <label className="block text-sm font-medium mb-2">转账模式</label>
        <div className="flex space-x-4">
          <label className="inline-flex items-center">
            <input
              type="radio"
              checked={transferMode === 'oneToMany'}
              onChange={() => {
                setTransferMode('oneToMany');
                setSelectedFromWallets(new Set());
                setSelectedToWallets(new Set());
              }}
              className="form-radio h-4 w-4 text-blue-600"
              name="transferMode"
            />
            <span className="ml-2">一对多转账</span>
          </label>
          <label className="inline-flex items-center">
            <input
              type="radio"
              checked={transferMode === 'manyToOne'}
              onChange={() => {
                setTransferMode('manyToOne');
                setSelectedFromWallets(new Set());
                setSelectedToWallets(new Set());
              }}
              className="form-radio h-4 w-4 text-blue-600"
              name="transferMode"
            />
            <span className="ml-2">多对一转账</span>
          </label>
        </div>
      </div>

      {/* 钱包表格区域 */}
      <div className="grid grid-cols-2 gap-6">
        <WalletTable 
          wallets={wallets}
          selectedWallets={selectedFromWallets}
          onSelectWallet={setSelectedFromWallets}
          title="转出钱包"
          selectedToken={selectedToken}
          networkName={networkName}
          customTokenInfo={customTokenInfo}
          singleSelect={transferMode === 'oneToMany'}
          onQueryBalance={() => queryBalance(wallets.map(w => w.address))}
          onResetNonce={resetNonce}
          isFrom={true}
          transferMode={transferMode}
        />
        <WalletTable 
          wallets={wallets}
          selectedWallets={selectedToWallets}
          onSelectWallet={setSelectedToWallets}
          title="接收钱包"
          selectedToken={selectedToken}
          networkName={networkName}
          customTokenInfo={customTokenInfo}
          singleSelect={transferMode === 'manyToOne'}
          onQueryBalance={() => queryBalance(wallets.map(w => w.address))}
          isFrom={false}
          transferMode={transferMode}
        />
      </div>

      {/* 转账设置区域 */}
      <div className="border rounded-lg p-4 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          {/* Token type selector */}
          <div>
            <label className="block text-sm font-medium">代币类型</label>
            <select
              value={selectedToken}
              onChange={(e) => setSelectedToken(e.target.value)}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
            >
              <option value="native">原生代币 ({networkName})</option>
              <option value="custom">自定义代币</option>
            </select>
          </div>

          {/* 自定义代币地址输入 */}
          {selectedToken === 'custom' && (
            <div>
              <label className="block text-sm font-medium">代币合约地址</label>
              <div className="mt-1 flex rounded-md shadow-sm">
                <input
                  type="text"
                  value={customTokenAddress}
                  onChange={(e) => setCustomTokenAddress(e.target.value)}
                  className="flex-1 rounded-l-md border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  placeholder="输入代币合约地址"
                />
                <button
                  onClick={loadCustomToken}
                  className="inline-flex items-center px-3 rounded-r-md border border-l-0 border-gray-300 bg-gray-50 hover:bg-gray-100"
                >
                  加载
                </button>
              </div>
              {customTokenInfo && (
                <div className="mt-1 text-sm">
                  {customTokenInfo.symbol} (精度: {customTokenInfo.decimals})
                </div>
              )}
            </div>
          )}

          {/* 转账金额输入 */}
          <div>
            <label className="block text-sm font-medium">转账金额</label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
              placeholder="输入转账金额"
            />
            
            {/* 一键清空钱包按钮，仅在多对一模式显示 */}
            {transferMode === 'manyToOne' && (
              <button
                onClick={executeEmptyWallets}
                className="mt-2 w-full px-3 py-1.5 bg-purple-500 text-white rounded hover:bg-purple-600 flex items-center justify-center"
                disabled={!provider || selectedFromWallets.size === 0 || selectedToWallets.size !== 1 || isLoading}
              >
                <ArrowRight className="w-4 h-4 mr-2" />
                一键清空所有钱包（预留 Gas）
              </button>
            )}
          </div>

          {/* Gas 设置 */}
          <div>
            <label className="block text-sm font-medium">Gas 设置</label>
            <div className="mt-1 space-y-2">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center">
                  <input
                    type="checkbox"
                    checked={autoGas}
                    onChange={(e) => setAutoGas(e.target.checked)}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span className="ml-2 text-sm">自动 Gas</span>
                </label>
                {autoGas && (
                  <div className="text-sm text-gray-600">
                    <span className="mr-4">Base: {currentGas.base} Gwei</span>
                    <span>Priority: {currentGas.priority} Gwei</span>
                  </div>
                )}
              </div>

              {!autoGas && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs text-gray-500">Base Gas (Gwei)</label>
                    <input
                      type="number"
                      value={baseGas}
                      onChange={(e) => setBaseGas(e.target.value)}
                      className="block w-full rounded-md border-gray-300 text-sm"
                      placeholder="Base Gas"
                    />
                    <div className="text-xs text-gray-500 mt-1">
                      当前: {currentGas.base} Gwei
                    </div>
                  </div>
                  
                  <div>
                    <label className="block text-xs text-gray-500">Priority Gas (Gwei)</label>
                    <input
                      type="number"
                      value={priorityGas}
                      onChange={(e) => setPriorityGas(e.target.value)}
                      className="block w-full rounded-md border-gray-300 text-sm"
                      placeholder="Priority Gas"
                    />
                    <div className="text-xs text-gray-500 mt-1">
                      当前: {currentGas.priority} Gwei
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-500">Gas Limit</label>
                    <input
                      type="number"
                      value={gasLimit}
                      onChange={(e) => setGasLimit(e.target.value)}
                      className="block w-full rounded-md border-gray-300 text-sm"
                      placeholder="Gas Limit"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 并发设置 */}
        <div className="border-t mt-4 pt-4">
          <label className="block text-sm font-medium mb-2">并发设置</label>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-gray-500">每批数量</label>
              <input
                type="number"
                value={batchSize}
                onChange={(e) => setBatchSize(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 text-sm"
                placeholder="每批发送数量"
                min="1"
              />
              <span className="text-xs text-gray-500 mt-1">
                建议: 10-20（取决于节点限制）
              </span>
            </div>
            
            <div>
              <label className="block text-xs text-gray-500">批次间隔 (秒)</label>
              <input
                type="number"
                value={sendInterval}
                onChange={(e) => setSendInterval(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 text-sm"
                placeholder="批次间隔时间"
                min="0"
              />
              <span className="text-xs text-gray-500 mt-1">
                0 = 无间隔，连续发送
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <input
            type="checkbox"
            checked={waitForConfirm}
            onChange={(e) => setWaitForConfirm(e.target.checked)}
            className="rounded border-gray-300 text-blue-600"
          />
          <span className="text-sm">等待交易确认</span>
        </div>

        <div className="flex space-x-4">
          <button
            onClick={handleTransferClick}
            disabled={isLoading || !provider || 
              (transferMode === 'oneToMany' && selectedFromWallets.size !== 1) ||
              (transferMode === 'manyToOne' && selectedToWallets.size !== 1)}
            className="flex items-center px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
          >
            <ArrowRight className="w-4 h-4 mr-2" />
            执行转账
          </button>
        </div>
      </div>

      {isLoading && progress.total > 0 && (
        <div className="mt-4">
          <div className="flex items-center space-x-4 text-sm text-gray-600">
            <span>处理进度: {progress.current}/{progress.total}</span>
            <span className="text-red-500">失败: {progress.failed}</span>
          </div>
        </div>
      )}

      <div className="mt-4">
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-lg font-semibold">日志</h2>
          <div className="flex items-center space-x-4">
            <div className="flex items-center">
              <input 
                type="checkbox" 
                id="showEthersLogsOnly" 
                className="mr-2" 
                onChange={(e) => setShowEthersLogsOnly(e.target.checked)}
              />
              <label htmlFor="showEthersLogsOnly" className="text-sm text-gray-600">
                只显示 Ethers 交易信息
              </label>
            </div>
            <button 
              onClick={handleClearAllLogs}
              className="px-3 py-1 bg-red-500 text-white text-sm rounded hover:bg-red-600 focus:outline-none flex items-center"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1">
                <path d="M3 6h18"></path>
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
              </svg>
              清除日志
            </button>
          </div>
        </div>
        {showEthersLogsOnly ? (
          <EthersLogFilter
            logs={logs}
            clearLogs={clearLogs}
            forceRefreshRpc={forceRefresh}
            rpcUrl={rpcUrl}
            chainId={chainId}
          />
        ) : (
          <LogPanel logs={logs} chainId={chainId} />
        )}
      </div>

      {showRpcModal && (
        <RpcModal
          isOpen={showRpcModal}
          onClose={() => setShowRpcModal(false)}
          currentRpcUrl={rpcUrl}
          onConnect={handleRpcConnect}
        />
      )}

      <ConfirmationModal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={executeTransfer}
        fromWallets={Array.from(selectedFromWallets)}
        toWallets={Array.from(selectedToWallets)}
        amount={amount}
        tokenInfo={{
          type: selectedToken,
          customInfo: customTokenInfo
        }}
        gasSettings={{
          autoGas,
          baseGas,
          priorityGas,
          gasLimit
        }}
        transferMode={transferMode}
        networkName={networkName}
      />
    </div>
  );
}

export default TransferManager;

export const EthersLogFilter = ({ logs, clearLogs, forceRefreshRpc, rpcUrl, chainId }) => {
  const [expandedTxHash, setExpandedTxHash] = useState(null);
  const [confirmedTxs, setConfirmedTxs] = useState({});
  const [isChecking, setIsChecking] = useState(false);
  const [provider, setProvider] = useState(null);
  const [lastChecked, setLastChecked] = useState(null);
  
  const handleClearLogs = () => {
    console.log('EthersLogFilter: 开始清除日志');
    
    setExpandedTxHash(null);
    setConfirmedTxs({});
    setLastChecked(null);
    
    if (clearLogs && typeof clearLogs === 'function') {
      try {
        clearLogs();
        console.log('EthersLogFilter: 调用父组件清除函数完成');
      } catch (err) {
        console.error('EthersLogFilter: 调用父组件清除函数失败', err);
      }
    } else {
      console.error('EthersLogFilter: clearLogs 函数不可用');
    }
  };

  useEffect(() => {
    const initProvider = async () => {
      try {
        if (rpcUrl) {
          console.log('EthersLogFilter: 初始化 provider, RPC URL:', rpcUrl);
          const newProvider = new ethers.JsonRpcProvider(rpcUrl);
          // Validate provider connectivity
          await newProvider.getNetwork();
          console.log('EthersLogFilter: Provider 初始化成功');
          setProvider(newProvider);
        } else {
          setProvider(null);
        }
      } catch (error) {
        console.error('EthersLogFilter: 初始化 provider 失败:', error);
      }
    };
    
    initProvider();
    
    return () => {
      console.log('EthersLogFilter: 组件卸载，清理资源');
    };
  }, [rpcUrl]);
  
  useEffect(() => {
    if (logs.length === 0) {
      console.log('EthersLogFilter: 检测到日志被清空，重置组件状态');
      setExpandedTxHash(null);
      setConfirmedTxs({});
      setLastChecked(null);
    }
  }, [logs.length]);
  
  const ethersLogs = logs.filter(log => log.txHash);

  const transactionsByHash = useMemo(() => {
    return ethersLogs.reduce((acc, log) => {
      if (!acc[log.txHash]) {
        acc[log.txHash] = [];
      }
      acc[log.txHash].push(log);
      return acc;
    }, {});
  }, [ethersLogs]);

  const checkTransactionStatus = useCallback(async () => {
    if (!provider || isChecking) {
      console.log('EthersLogFilter: 跳过检查，provider 不可用或正在检查中');
      return;
    }
    
    setIsChecking(true);
    console.log('EthersLogFilter: 开始检查交易状态');
    
    const txHashes = Object.keys(transactionsByHash);
    console.log(`EthersLogFilter: 共有 ${txHashes.length} 个交易需要检查`);
    
    const pendingTxs = txHashes.filter(hash => 
      !confirmedTxs[hash] && 
      !transactionsByHash[hash].some(log => log.message.includes(CONFIRMED_LOG_KEYWORD))
    );
    
    console.log(`EthersLogFilter: 其中 ${pendingTxs.length} 个交易状态为待确认`);
    
    if (pendingTxs.length === 0) {
      setIsChecking(false);
      return;
    }

    try {
      const newConfirmedTxs = {...confirmedTxs};
      let hasNewConfirmations = false;

      for (const txHash of pendingTxs) {
        try {
          console.log(`EthersLogFilter: 检查交易 ${txHash}`);
          const receipt = await provider.getTransactionReceipt(txHash);
          if (receipt && receipt.blockNumber) {
            console.log(`EthersLogFilter: 交易已确认 ${txHash}, 区块高度: ${receipt.blockNumber}`);
            newConfirmedTxs[txHash] = true;
            hasNewConfirmations = true;
          } else {
            console.log(`EthersLogFilter: 交易未确认 ${txHash}`);
          }
        } catch (err) {
          console.error(`EthersLogFilter: 检查交易状态失败 ${txHash}`, err);
        }
      }

      if (hasNewConfirmations) {
        console.log('EthersLogFilter: 发现新确认交易，更新状态');
        setConfirmedTxs(newConfirmedTxs);
      }
      
      setLastChecked(new Date());
    } catch (error) {
      console.error('EthersLogFilter: 检查交易状态失败', error);
    } finally {
      setIsChecking(false);
      console.log('EthersLogFilter: 交易状态检查完成');
    }
  }, [provider, isChecking, transactionsByHash, confirmedTxs]);

  useEffect(() => {
    if (!provider) return;
    
    console.log('EthersLogFilter: 设置自动检查定时器');
    
    // Initial check
    checkTransactionStatus();
    
    const intervalId = setInterval(() => {
      console.log('EthersLogFilter: 定时检查触发');
      checkTransactionStatus();
    }, 8000);
    
    return () => {
      console.log('EthersLogFilter: 清理自动检查定时器');
      clearInterval(intervalId);
    };
  }, [provider, checkTransactionStatus]);

  const formatTxInfo = useCallback((txLogs) => {
    // Sort by timestamp
    const sortedLogs = [...txLogs].sort((a, b) => getLogExactTime(a) - getLogExactTime(b));
    
    const firstLog = sortedLogs[0];
    const lastLog = sortedLogs[sortedLogs.length - 1];
    
    const addressMatch = firstLog.message.match(/\[(0x[a-fA-F0-9]{1,6}\.{3}[a-fA-F0-9]{1,4})\]/);
    
    const fullAddressMatch = !addressMatch ? 
      firstLog.message.match(/\[(0x[a-fA-F0-9]{40})\]/) : null;
    
    const address = addressMatch ? addressMatch[1] : 
                    fullAddressMatch ? fullAddressMatch[1] : '未知地址';
    
    let status = '待确认';
    if (sortedLogs.some(log => log.message.includes(CONFIRMED_LOG_KEYWORD)) || confirmedTxs[firstLog.txHash]) {
      status = '已确认';
    } else if (sortedLogs.some(log => log.type === 'error')) {
      status = '失败';
    }
    
    // Derive transaction type
    const isNative = sortedLogs.some(log => log.message.includes('原生代币'));
    const isToken = sortedLogs.some(log => log.message.includes('代币交易'));
    
    let txType = '未知';
    if (isNative) {
      txType = '原生代币';
    } else if (isToken) {
      txType = 'ERC20代币';
    }
    
    return {
      txHash: firstLog.txHash,
      address,
      status,
      timestamp: firstLog.timestamp,
      exactTime: getLogExactTime(firstLog),
      type: lastLog.type,
      txType,
      details: sortedLogs
    };
  }, [confirmedTxs]);

  const transactions = useMemo(() => {
    return Object.values(transactionsByHash).map(txLogs => formatTxInfo(txLogs));
  }, [transactionsByHash, formatTxInfo]);
  
  const toggleExpand = (txHash) => {
    if (expandedTxHash === txHash) {
      setExpandedTxHash(null);
    } else {
      setExpandedTxHash(txHash);
    }
  };
  
  const exportTransactionsAsJson = () => {
    const exportData = transactions.map(tx => ({
      txHash: tx.txHash,
      address: tx.address,
      status: tx.status,
      timestamp: tx.timestamp,
      exactTime: tx.exactTime,
      txType: tx.txType,
      details: tx.details.map(log => ({
        timestamp: log.timestamp,
        exactTime: getLogExactTime(log),
        message: log.message,
        type: log.type
      }))
    }));
    
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ethers_transactions_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 0);
  };

  const getLastCheckedText = () => {
    if (!lastChecked) return '尚未检查';
    
    // Format time as HH:MM:SS
    return `上次检查: ${lastChecked.toLocaleTimeString()}`;
  };

  const forceRefresh = useCallback(async () => {
    try {
      console.log('EthersLogFilter: 强制刷新开始');
      if (!provider) {
        console.log('EthersLogFilter: provider 不可用，跳过强制刷新');
        return;
      }
      setIsChecking(true);
      
      if (forceRefreshRpc) {
        await forceRefreshRpc();
      }
            
      const txHashes = Object.keys(transactionsByHash);
      console.log(`EthersLogFilter: 强制刷新，当前 ${txHashes.length} 个交易需要检查`);
      
      const newConfirmedTxs = {...confirmedTxs};
      let hasNewConfirmations = false;
      
      for (const txHash of txHashes) {
        if (!confirmedTxs[txHash] && !transactionsByHash[txHash].some(log => log.message.includes(CONFIRMED_LOG_KEYWORD))) {
          try {
            console.log(`EthersLogFilter: 强制检查交易 ${txHash}`);
            const receipt = await provider.getTransactionReceipt(txHash);
            if (receipt && receipt.blockNumber) {
              console.log(`EthersLogFilter: 强制检查已确认 ${txHash}, 区块高度: ${receipt.blockNumber}`);
              newConfirmedTxs[txHash] = true;
              hasNewConfirmations = true;
            } else {
              console.log(`EthersLogFilter: 交易仍未确认: ${txHash}`);
            }
          } catch (err) {
            console.error(`EthersLogFilter: 强制检查交易失败 ${txHash}`, err);
          }
        }
      }
      
      if (hasNewConfirmations) {
        console.log('EthersLogFilter: 强制刷新发现新的已确认交易');
        setConfirmedTxs(newConfirmedTxs);
      }
      
      setLastChecked(new Date());
    } catch (error) {
      console.error('EthersLogFilter: 强制刷新失败:', error);
    } finally {
      setIsChecking(false);
      console.log('EthersLogFilter: 强制刷新完成');
    }
  }, [provider, transactionsByHash, confirmedTxs, forceRefreshRpc]);

  return (
    <div className="ethers-log-panel">
      <div className="flex justify-between items-center mb-2">
        <div className="flex items-center">
          <h3 className="text-lg font-medium">Ethers 交易日志 ({transactions.length})</h3>
          {lastChecked && (
            <span className="text-xs text-gray-500 ml-3">{getLastCheckedText()}</span>
          )}
        </div>
        <div className="flex space-x-2">
          {transactions.length > 0 && (
            <>
              <button 
                onClick={forceRefresh}
                className="px-3 py-1 bg-green-500 text-white text-sm rounded hover:bg-green-600 focus:outline-none flex items-center"
                disabled={isChecking}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1">
                  <path d="M21 2v6h-6"></path>
                  <path d="M3 12a9 9 0 0 1 15-6.7L21 8"></path>
                  <path d="M3 22v-6h6"></path>
                  <path d="M21 12a9 9 0 0 1-15 6.7L3 16"></path>
                </svg>
                {isChecking ? '检查中...' : '强制刷新'}
              </button>
              <button 
                onClick={exportTransactionsAsJson}
                className="px-3 py-1 bg-blue-500 text-white text-sm rounded hover:bg-blue-600 focus:outline-none flex items-center"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="7 10 12 15 17 10"></polyline>
                  <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
                导出 JSON
              </button>
              <button 
                onClick={handleClearLogs}
                className="px-3 py-1 bg-red-500 text-white text-sm rounded hover:bg-red-600 focus:outline-none flex items-center"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1">
                  <path d="M3 6h18"></path>
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                </svg>
                清除日志
              </button>
            </>
          )}
        </div>
      </div>
      <div className="log-container border rounded-lg overflow-hidden">
        {transactions.length === 0 ? (
          <div className="p-4 text-center text-gray-500">没有交易日志</div>
        ) : (
          <div className="log-list divide-y">
            {transactions.map(tx => (
              <div key={tx.txHash}>
                <div 
                  className={`p-3 ${tx.status === '已确认' ? 'bg-green-50' : tx.status === '失败' ? 'bg-red-50' : 'bg-yellow-50'} cursor-pointer`}
                  onClick={() => toggleExpand(tx.txHash)}
                >
                  <div className="flex justify-between items-center mb-1">
                    <div className="flex items-center">
                      <span className={`px-2 py-0.5 rounded text-xs mr-2 ${
                        tx.status === '已确认' ? 'bg-green-200 text-green-800' : 
                        tx.status === '失败' ? 'bg-red-200 text-red-800' : 
                        'bg-yellow-200 text-yellow-800'
                      }`}>
                        {tx.status}
                      </span>
                      <span className="font-medium">{tx.txType}</span>
                    </div>
                    <span className="text-sm text-gray-500">{tx.timestamp}</span>
                  </div>
                  <div className="flex items-center space-x-2 mb-1">
                    <span className="text-xs text-gray-600">发送地址:</span>
                    <span className="text-sm font-mono truncate">{tx.address}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <span className="text-xs mr-2">交易哈希:</span>
                      <a 
                        href={getTxExplorerUrl(chainId, tx.txHash)}
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="text-blue-500 hover:text-blue-700 font-mono text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {tx.txHash.substring(0, 10)}...{tx.txHash.substring(tx.txHash.length - 8)}
                      </a>
                    </div>
                    <span className="text-gray-500">
                      {expandedTxHash === tx.txHash ? '▼' : '▶'}
                    </span>
                  </div>
                </div>
                
                {/* 展开的交易详情 */}
                {expandedTxHash === tx.txHash && (
                  <div className="bg-gray-50 p-3 border-t text-sm">
                    <h4 className="font-medium mb-2">交易详情</h4>
                    <div className="space-y-1">
                      {tx.details.map((log, index) => (
                        <div key={index} className="flex items-start">
                          <span className="text-gray-500 mr-2 w-24 flex-shrink-0">{log.timestamp}</span>
                          <span className={`flex-grow ${
                            log.type === 'error' ? 'text-red-600' : 
                            log.type === 'success' ? 'text-green-600' : 
                            'text-gray-700'
                          }`}>
                            {log.message}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
