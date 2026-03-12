import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { ethers } from 'ethers';
import { Search, RefreshCw, Copy } from 'lucide-react';
import { decryptPrivateKey } from '../utils/crypto';
import RpcModal from '../components/common/RpcModal';
import { safeMultiply, safeFormat } from '../utils/precision';
import { getTxExplorerUrl } from '../utils/explorer';
import { createLogEntry, sortLogsByExactTimeDesc } from '../utils/logs';

// 添加创建签名者的辅助函数
const createSigner = (provider, privateKey) => {
  try {
    const decryptedKey = decryptPrivateKey(privateKey);
    return new ethers.Wallet(decryptedKey, provider);
  } catch (err) {
    console.error('Failed to decrypt private key:', err);
    throw new Error('私钥解密失败');
  }
};


// 钱包表格组件
const WalletTable = ({ 
  wallets, 
  selectedWallets, 
  onSelectWallet, 
  title, 
  selectedToken, 
  networkName, 
  customTokenInfo,
  onQueryBalance,
  singleSelect,
  children
}) => {
  const groups = useMemo(() => {
    const groupSet = new Set(['全部', ...wallets.map(w => w.group || '默认')]);
    return Array.from(groupSet);
  }, [wallets]);

  const [selectedGroup, setSelectedGroup] = useState('全部');
  const [filter, setFilter] = useState('');
  const [showMultiGroupSelect, setShowMultiGroupSelect] = useState(false);
  const [selectedGroups, setSelectedGroups] = useState([]);

  const filteredWallets = useMemo(() => {
    let result = wallets;
    
    // 先按分组筛选
    if (selectedGroup !== '全部') {
      result = result.filter(w => (w.group || '默认') === selectedGroup);
    }
    
    // 再按搜索筛选
    if (filter) {
      const lowerFilter = filter.toLowerCase();
      result = result.filter(w => 
        w.address.toLowerCase().includes(lowerFilter) || 
        (w.note && w.note.toLowerCase().includes(lowerFilter))
      );
    }
    
    return result;
  }, [wallets, selectedGroup, filter]);

  const handleMultiGroupSelect = () => {
    if (selectedGroups.length === 0) return;
    
    const newSelected = new Set(selectedWallets);
    
    wallets.forEach(wallet => {
      const walletGroup = wallet.group || '默认';
      if (selectedGroups.includes(walletGroup)) {
        newSelected.add(wallet.address);
      }
    });
    
    onSelectWallet(newSelected);
    setSelectedGroups([]);
    setShowMultiGroupSelect(false);
  };

  return (
    <div className="border rounded-lg overflow-hidden">
      <div className="bg-gray-50 px-4 py-2 border-b flex justify-between items-center">
        <h3 className="text-lg font-semibold text-black">{title}</h3>
        <div className="flex space-x-2">
          {!singleSelect && (
            <>
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="px-2 py-1 border rounded text-sm text-black"
              >
                {groups.map(group => (
                  <option key={group} value={group}>
                    {group === '全部' ? '选择分组' : group}
                  </option>
                ))}
              </select>
              
              <button
                onClick={() => setShowMultiGroupSelect(!showMultiGroupSelect)}
                className="px-2 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
              >
                批量选择分组
              </button>
            </>
          )}
          <button
            onClick={onQueryBalance}
            className="flex items-center px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600"
          >
            <Search className="w-4 h-4 mr-1" />
            查询余额
          </button>
        </div>
      </div>
      
      {!singleSelect && showMultiGroupSelect && (
        <div className="p-3 border-b bg-gray-50">
          <div className="mb-2 text-sm font-medium text-black">选择要批量添加的分组:</div>
          <div className="flex flex-wrap gap-2 mb-3">
            {groups.filter(g => g !== '全部').map(group => (
              <label key={group} className="flex items-center space-x-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedGroups.includes(group)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedGroups([...selectedGroups, group]);
                    } else {
                      setSelectedGroups(selectedGroups.filter(g => g !== group));
                    }
                  }}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <span className="text-sm text-black">{group}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleMultiGroupSelect}
              disabled={selectedGroups.length === 0}
              className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 text-sm"
            >
              选择这些分组的钱包
            </button>
          </div>
        </div>
      )}
      
      <div className="px-4 py-2 border-b">
        <input
          type="text"
          placeholder="搜索地址或备注"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-full px-3 py-1 border rounded text-black"
        />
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
                    checked={selectedWallets.size > 0 && selectedWallets.size === filteredWallets.length}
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
                    name={singleSelect ? "singleSelectGroup" : undefined}
                  />
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-sm font-mono text-black">
                  {wallet.address.substring(0, 8)}...{wallet.address.substring(wallet.address.length - 4)}
                  <button
                    onClick={() => navigator.clipboard.writeText(wallet.address)}
                    className="ml-1 text-gray-500 hover:text-gray-700"
                    title="复制地址"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-sm text-black">
                  {wallet.note || '-'}
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-sm text-black">
                  {wallet.group || '默认'}
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-sm text-black">
                  {wallet.balance || '0'} {customTokenInfo?.symbol || 'ETH'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {children}
    </div>
  );
};

function Disperse() {
  const [provider, setProvider] = useState(null);
  const [rpcUrl, setRpcUrl] = useState(() => localStorage.getItem('lastRpcUrl') || '');
  const [networkName, setNetworkName] = useState('未连接');
  const [chainId, setChainId] = useState(1);
  const [showRpcModal, setShowRpcModal] = useState(false);
  const [wallets, setWallets] = useState([]);
  const [selectedFromWallets, setSelectedFromWallets] = useState(new Set());
  const [selectedToWallets, setSelectedToWallets] = useState(new Set());
  const [customTokenInfo, setCustomTokenInfo] = useState(null);
  
  // 添加代币相关状态
  const [selectedToken, setSelectedToken] = useState('native');
  const [customTokenAddress, setCustomTokenAddress] = useState('');
  
  // 添加 Disperse 合约相关状态
  const [disperseContractType, setDisperseContractType] = useState('default');
  const [customDisperseAddress, setCustomDisperseAddress] = useState('');
  const [disperseAddress, setDisperseAddress] = useState('0xD152f549545093347A162Dce210e7293f1452150');

  // 添加分发状态
  const [isDispersing, setIsDispersing] = useState(false);
  const [disperseStatus, setDisperseStatus] = useState(null);

  // 修改分发金额相关状态
  const [singleAmount, setSingleAmount] = useState('');
  const [totalAmount, setTotalAmount] = useState('0');

  // 添加日志相关状态
  const [logs, setLogs] = useState([]);
  const [showLogs, setShowLogs] = useState(true);
  
  // 添加GAS信息状态
  const [gasInfo, setGasInfo] = useState({
    baseFee: null,
    priorityFee: null,
    totalGas: null,
    isLoading: false
  });
  
  // 使用 useRef 管理 interval，避免 stale closure 问题
  const gasIntervalRef = useRef(null);
  
  // 添加状态
  const [useCustomGas, setUseCustomGas] = useState(false);
  const [customGasLimit, setCustomGasLimit] = useState('300000');
  const [customMaxFeePerGas, setCustomMaxFeePerGas] = useState('');
  const [customMaxPriorityFee, setCustomMaxPriorityFee] = useState('');
  
  // 在 Disperse 组件中添加新的状态
  const [useImportedWallets, setUseImportedWallets] = useState(false);
  const [importedWallets, setImportedWallets] = useState([]);
  
  // 添加日志的函数
  const addLog = (message, type = 'info') => {
    const logEntry = createLogEntry({
      message,
      type,
      timeKey: 'time'
    });
    
    setLogs(prev => {
      const newLogs = sortLogsByExactTimeDesc([logEntry, ...prev]);
      // 最多保留50条日志
      return newLogs.slice(0, 50);
    });
  };
  
  // 清空日志
  const clearLogs = () => setLogs([]);

  // 实时查询GAS信息的函数
  const queryGasPrice = useCallback(async () => {
    if (!provider) return;
    
    try {
      setGasInfo(prev => ({ ...prev, isLoading: true }));
      
      // 获取费用数据
      const feeData = await provider.getFeeData();
      
      // 定义变量来存储gas信息
      let baseFee = null;
      let priorityFee = null;
      let totalGas = null;
      
      // 检查是否支持EIP-1559（如ETH主网）
      if (feeData.maxFeePerGas && feeData.maxPriorityFeePerGas) {
        // EIP-1559 链
        try {
          const block = await provider.getBlock("latest");
          baseFee = block.baseFeePerGas;
          priorityFee = feeData.maxPriorityFeePerGas;
          totalGas = baseFee + priorityFee;
        } catch (blockError) {
          console.error("获取区块信息失败:", blockError);
        }
      }
      
      // 如果不是EIP-1559或获取失败，则使用传统gasPrice
      if (!baseFee && feeData.gasPrice) {
        // 传统链（如BSC）
        baseFee = feeData.gasPrice;
        priorityFee = ethers.parseUnits("0", "gwei"); // BSC没有priorityFee
        totalGas = feeData.gasPrice;
      }
      
      setGasInfo({
        baseFee: baseFee ? ethers.formatUnits(baseFee, "gwei") : "N/A",
        priorityFee: priorityFee ? ethers.formatUnits(priorityFee, "gwei") : "N/A", 
        totalGas: totalGas ? ethers.formatUnits(totalGas, "gwei") : "N/A",
        isLoading: false
      });
    } catch (error) {
      console.error("查询GAS价格失败:", error);
      setGasInfo({
        baseFee: "Error",
        priorityFee: "Error",
        totalGas: "Error",
        isLoading: false
      });
    }
  }, [provider]);
  
  // 当RPC提供者变化时设置GAS查询定时器
  useEffect(() => {
    // 清除已有定时器
    if (gasIntervalRef.current) {
      clearInterval(gasIntervalRef.current);
      gasIntervalRef.current = null;
    }
    
    // 如果有provider则开始定时查询
    if (provider) {
      // 立即执行一次查询
      queryGasPrice();
      
      // 设置3秒间隔
      gasIntervalRef.current = setInterval(queryGasPrice, 3000);
    }
    
    // 组件卸载时清除定时器
    return () => {
      if (gasIntervalRef.current) {
        clearInterval(gasIntervalRef.current);
        gasIntervalRef.current = null;
      }
    };
  }, [provider, queryGasPrice]);

  // 初始化时连接上次的 RPC
  useEffect(() => {
    const connectLastRpc = async () => {
      if (rpcUrl) {
        try {
          const newProvider = new ethers.JsonRpcProvider(rpcUrl);
          const network = await newProvider.getNetwork();
          setProvider(newProvider);
          setNetworkName(network.name);
          setChainId(Number(network.chainId || 1));
        } catch (err) {
          localStorage.removeItem('lastRpcUrl');
          setRpcUrl('');
          setProvider(null);
          setNetworkName('未连接');
          setChainId(1);
        }
      }
    };
    connectLastRpc();
  }, []);

  // 加载钱包数据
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

  const handleRpcConnect = async (url, newProvider) => {
    try {
      const network = await newProvider.getNetwork();
      setProvider(newProvider);
      setRpcUrl(url);
      setNetworkName(network.name);
      setChainId(Number(network.chainId || 1));
      localStorage.setItem('lastRpcUrl', url);
      setShowRpcModal(false);
      addLog(`已成功连接到网络: ${network.name}`, 'success');
    } catch (err) {
      console.error('RPC连接失败:', err);
      addLog(`RPC连接失败: ${err.message}`, 'error');
    }
  };

  const queryBalance = async () => {
    if (!provider) {
      alert('请先连接RPC网络');
      addLog('余额查询失败：未连接RPC网络', 'error');
      return;
    }

    if (selectedToken === 'custom' && !customTokenInfo) {
      alert('请先加载自定义代币信息');
      addLog('余额查询失败：未加载自定义代币信息', 'error');
      return;
    }
    
    // 确定要查询的钱包列表
    let walletsToQuery = [];
    
    // 检查是否是转出钱包的查询（无论是否在使用导入钱包模式）
    if (selectedFromWallets.size > 0) {
      const fromWallets = wallets.filter(w => selectedFromWallets.has(w.address));
      walletsToQuery = [...fromWallets];
    }
    
    // 接收钱包的查询
    if (useImportedWallets) {
      if (selectedToWallets.size > 0) {
        const toWallets = importedWallets.filter(w => selectedToWallets.has(w.address));
        walletsToQuery = [...walletsToQuery, ...toWallets];
      }
    } else {
      if (selectedToWallets.size > 0) {
        const toWallets = wallets.filter(w => selectedToWallets.has(w.address));
        walletsToQuery = [...walletsToQuery, ...toWallets];
      } else if (walletsToQuery.length === 0) {
        // 如果既没有选择转出钱包，也没有选择接收钱包，查询所有钱包
        walletsToQuery = wallets;
      }
    }
    
    if (walletsToQuery.length === 0) {
      alert('没有选择要查询的钱包');
      addLog('余额查询失败：未选择钱包', 'error');
      return;
    }
    
    addLog(`开始查询${walletsToQuery.length}个钱包的余额...`, 'info');
    
    // 更新钱包状态的函数
    const updateWalletBalance = (address, balance) => {
      // 检查地址是否在导入的钱包中
      const isInImportedWallets = importedWallets.some(w => w.address === address);
      // 检查地址是否在常规钱包中
      const isInRegularWallets = wallets.some(w => w.address === address);
      
      if (isInImportedWallets) {
        setImportedWallets(prev => prev.map(w => 
          w.address === address ? {...w, balance} : w
        ));
      }
      
      if (isInRegularWallets) {
        setWallets(prev => prev.map(w => 
          w.address === address ? {...w, balance} : w
        ));
      }
    };
    
    // 先将所有要查询的钱包状态设置为"查询中..."
    walletsToQuery.forEach(w => {
      updateWalletBalance(w.address, '查询中...');
    });
    
    // 余下的查询代码保持不变
    let successCount = 0;
    let failCount = 0;
    
    // 创建查询函数
    const queryWalletBalance = async (wallet) => {
      try {
        let balance;
        
        if (selectedToken === 'native') {
          balance = await provider.getBalance(wallet.address);
          balance = ethers.formatEther(balance);
        } else if (selectedToken === 'custom' && customTokenInfo) {
          const tokenContract = new ethers.Contract(
            customTokenInfo.address,
            ["function balanceOf(address) view returns (uint256)"],
            provider
          );
          
          const rawBalance = await tokenContract.balanceOf(wallet.address);
          balance = ethers.formatUnits(rawBalance, customTokenInfo.decimals);
        }
        
        successCount++;
        return {
          address: wallet.address,
          balance: safeFormat(balance, 6),
          success: true
        };
        
      } catch (err) {
        console.error('查询失败:', err);
        failCount++;
        return {
          address: wallet.address,
          balance: '查询失败',
          success: false
        };
      }
    };
    
    // 每次并发5个查询
    const batchSize = 5;
    for (let i = 0; i < walletsToQuery.length; i += batchSize) {
      const batch = walletsToQuery.slice(i, Math.min(i + batchSize, walletsToQuery.length));
      const results = await Promise.all(batch.map(queryWalletBalance));
      
      // 更新钱包余额
      results.forEach(result => {
        updateWalletBalance(result.address, result.balance);
      });
    }
    
    addLog(`余额查询完成：成功 ${successCount} 个，失败 ${failCount} 个`, 
           failCount > 0 ? 'warning' : 'success');
  };

  // 添加加载自定义代币的函数
  const loadCustomToken = async () => {
    if (!provider || !customTokenAddress || !ethers.isAddress(customTokenAddress)) {
      if (customTokenAddress && !ethers.isAddress(customTokenAddress)) {
        console.error("无效的代币地址");
      }
      setCustomTokenInfo(null);
      return;
    }

    try {
      // ERC20代币ABI
      const erc20Abi = [
        "function balanceOf(address owner) view returns (uint256)",
        "function decimals() view returns (uint8)",
        "function symbol() view returns (string)",
        "function name() view returns (string)"
      ];
      
      const tokenContract = new ethers.Contract(customTokenAddress, erc20Abi, provider);
      
      // 获取代币信息
      const [symbol, name, decimals] = await Promise.all([
        tokenContract.symbol(),
        tokenContract.name(),
        tokenContract.decimals()
      ]);
      
      setCustomTokenInfo({
        address: customTokenAddress,
        symbol,
        name,
        decimals
      });
      
      console.log(`已加载代币: ${name} (${symbol})`);
    } catch (error) {
      console.error(`加载代币失败: ${error.message}`);
      setCustomTokenInfo(null);
    }
  };

  // 添加切换 Disperse 合约地址的处理函数
  const handleDisperseContractChange = (type) => {
    setDisperseContractType(type);
    if (type === 'default') {
      setDisperseAddress('0xD152f549545093347A162Dce210e7293f1452150');
    }
  };

  // 添加设置自定义 Disperse 地址的处理函数
  const handleSetCustomDisperseAddress = () => {
    if (customDisperseAddress && ethers.isAddress(customDisperseAddress)) {
      setDisperseAddress(customDisperseAddress);
      // 保存到 localStorage
      localStorage.setItem('customDisperseAddress', customDisperseAddress);
      // 添加成功反馈提示
      addLog(`成功设置自定义合约地址: ${customDisperseAddress}`, 'success');
      setDisperseStatus({
        type: 'success',
        message: `已成功切换到自定义合约: ${customDisperseAddress.substring(0, 10)}...`
      });
    } else {
      console.error("无效的合约地址");
      addLog('设置失败: 无效的合约地址', 'error');
      setDisperseStatus({
        type: 'error',
        message: '设置失败: 请输入有效的合约地址'
      });
    }
  };

  // 修改单个金额输入和总金额显示的处理方式（使用精度安全的计算）
  const handleSingleAmountChange = (e) => {
    const value = e.target.value;
    setSingleAmount(value);
    
    // 使用精度安全的方式计算总金额
    if (value && selectedToWallets.size > 0) {
      try {
        const calculatedTotal = safeMultiply(value, selectedToWallets.size);
        setTotalAmount(calculatedTotal);
      } catch (error) {
        console.error("计算失败", error);
        setTotalAmount('0');
      }
    } else {
      setTotalAmount('0');
    }
  };
  
  // 修改选择钱包的处理函数（使用精度安全的计算）
  const handleSelectToWallets = (newSelected) => {
    setSelectedToWallets(newSelected);
    
    // 当钱包选择变化时重新计算总金额
    if (singleAmount && newSelected.size > 0) {
      try {
        const calculatedTotal = safeMultiply(singleAmount, newSelected.size);
        setTotalAmount(calculatedTotal);
      } catch (error) {
        console.error("计算失败", error);
        setTotalAmount('0');
      }
    } else {
      setTotalAmount('0');
    }
  };

  // 修改执行分发的函数
  const handleDisperse = async () => {
    if (!provider || !singleAmount || selectedFromWallets.size === 0 || selectedToWallets.size === 0) {
      setDisperseStatus({
        type: 'error',
        message: '请确保已选择转出钱包、接收钱包，并输入有效的金额'
      });
      addLog('分发失败: 请检查钱包选择和金额输入', 'error');
      return;
    }

    if (selectedFromWallets.size !== 1) {
      setDisperseStatus({
        type: 'error',
        message: '分发仅支持单个转出钱包，请只选择一个转出钱包'
      });
      addLog('分发失败: 请选择单个转出钱包', 'error');
      return;
    }

    if (selectedToken === 'custom' && !customTokenInfo) {
      setDisperseStatus({
        type: 'error',
        message: '请先加载自定义代币信息'
      });
      addLog('分发失败: 未加载自定义代币信息', 'error');
      return;
    }
    
    setIsDispersing(true);
    setDisperseStatus({
      type: 'info',
      message: '准备分发...'
    });
    addLog('开始准备分发交易...', 'info');
    
    try {
      // 获取选中的转出钱包
      const fromWalletAddress = Array.from(selectedFromWallets)[0];
      const fromWallet = wallets.find(w => w.address === fromWalletAddress);
      const toWalletsCount = selectedToWallets.size;
      
      if (!fromWallet || !fromWallet.privateKey) {
        throw new Error('转出钱包信息不完整，无法获取私钥');
      }
      
      const shortFromAddr = `${fromWalletAddress.substring(0, 6)}...${fromWalletAddress.substring(fromWalletAddress.length - 4)}`;
      addLog(`转出钱包: ${shortFromAddr}，接收钱包数量: ${toWalletsCount}`, 'info');
      
      // 获取接收钱包地址列表
      const recipients = Array.from(selectedToWallets);
      
      // 计算单个接收者金额和总金额 - 根据代币精度处理
      let singleAmountBN;
      if (selectedToken === 'native') {
        singleAmountBN = ethers.parseEther(singleAmount);
      } else if (selectedToken === 'custom' && customTokenInfo) {
        singleAmountBN = ethers.parseUnits(singleAmount, customTokenInfo.decimals);
      } else {
        singleAmountBN = ethers.parseEther(singleAmount); // 默认回退到18位，防止崩溃
      }

      const totalAmountBN = singleAmountBN * BigInt(recipients.length);
      
      addLog(`每个钱包分发: ${singleAmount}, 总金额: ${totalAmount}`, 'info');
      
      // 创建签名者
      const signer = createSigner(provider, fromWallet.privateKey);
      
      // 加载Disperse合约
      const disperseAbi = [
        "function disperseEther(address[] recipients, uint256[] values) payable",
        "function disperseToken(address token, address[] recipients, uint256[] values)"
      ];
      
      const disperseContract = new ethers.Contract(disperseAddress, disperseAbi, signer);
      
      setDisperseStatus({
        type: 'info',
        message: '交易准备中...'
      });
      addLog('交易准备中...', 'info');
      
      let tx;
      
      // 获取当前 gas 信息
      const feeData = await provider.getFeeData();
      
      // 准备 gas 设置
      let gasSettings = {};
      
      if (useCustomGas) {
        const normalizedGasLimit = String(customGasLimit || '').trim();
        const normalizedMaxFee = String(customMaxFeePerGas || '').trim();
        const normalizedPriorityFee = String(customMaxPriorityFee || '').trim();

        if (!/^\d+$/.test(normalizedGasLimit) || BigInt(normalizedGasLimit) < 21000n) {
          throw new Error('Gas Limit 必须是大于等于 21000 的整数');
        }
        if (!normalizedMaxFee || Number(normalizedMaxFee) <= 0) {
          throw new Error('请输入有效的 Gas 费用 (Gwei)');
        }

        if (feeData.maxFeePerGas) {
          if (!normalizedPriorityFee || Number(normalizedPriorityFee) < 0) {
            throw new Error('请输入有效的优先费用 (Gwei)');
          }

          const maxFeePerGas = ethers.parseUnits(normalizedMaxFee, 'gwei');
          const maxPriorityFeePerGas = ethers.parseUnits(normalizedPriorityFee, 'gwei');
          if (maxFeePerGas <= maxPriorityFeePerGas) {
            throw new Error('Max Fee 必须大于 Priority Fee');
          }

          // EIP-1559
          gasSettings = {
            maxFeePerGas,
            maxPriorityFeePerGas,
            gasLimit: BigInt(normalizedGasLimit)
          };
        } else {
          // 传统
          gasSettings = {
            gasPrice: ethers.parseUnits(normalizedMaxFee, 'gwei'),
            gasLimit: BigInt(normalizedGasLimit)
          };
        }
      } else {
        // 使用自动 gas 设置的逻辑
        // ... 之前的自动 gas 设置代码 ...
      }
      
      // 在发送交易时使用 gas 设置
      if (selectedToken === 'native') {
        const values = recipients.map(() => singleAmountBN);
        tx = await disperseContract.disperseEther(
          recipients,
          values,
          { 
            value: totalAmountBN,
            ...gasSettings  // 添加 gas 设置
          }
        );
      } else if (selectedToken === 'custom' && customTokenInfo) {
        // ERC20代币分发
        // 需要先授权
        const erc20Abi = [
          "function approve(address spender, uint256 amount) returns (bool)",
          "function balanceOf(address owner) view returns (uint256)"
        ];
        
        const tokenContract = new ethers.Contract(customTokenInfo.address, erc20Abi, signer);
        
        setDisperseStatus({
          type: 'info',
          message: '授权代币使用权...'
        });
        addLog('授权代币使用权...', 'info');
        
        const approveTx = await tokenContract.approve(disperseAddress, totalAmountBN);
        await approveTx.wait();
        
        addLog('授权成功，准备分发...', 'success');
        setDisperseStatus({
          type: 'info',
          message: '授权成功，准备分发...'
        });
        
        const values = recipients.map(() => singleAmountBN);
        tx = await disperseContract.disperseToken(
          customTokenInfo.address,
          recipients,
          values,
          gasSettings  // 添加 gas 设置
        );
      } else {
        throw new Error('无效的代币设置');
      }
      
      setDisperseStatus({
        type: 'info',
        message: `交易已提交，等待确认: ${tx.hash}`
      });
      addLog(`交易已提交: ${tx.hash.substring(0, 10)}...`, 'info');
      
      const receipt = await tx.wait();
      
      setDisperseStatus({
        type: 'success',
        message: `分发成功! 交易哈希: ${receipt.hash}`,
        txHash: receipt.hash
      });
      addLog(`分发成功! 交易哈希: ${receipt.hash.substring(0, 10)}...`, 'success');
      
    } catch (error) {
      console.error('分发失败:', error);
      setDisperseStatus({
        type: 'error',
        message: `分发失败: ${error.message}`
      });
      addLog(`分发失败: ${error.message}`, 'error');
    } finally {
      setIsDispersing(false);
    }
  };

  // 添加处理CSV导入的函数
  const handleCsvImport = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const lines = text.split('\n');
      const wallets = lines
        .map(line => line.trim())
        .filter(line => line && ethers.isAddress(line))
        .map(address => ({
          address,
          balance: '0',
          note: '已导入',
          group: '导入组'
        }));

      setImportedWallets(wallets);
      setSelectedToWallets(new Set()); // 清空选择
      addLog(`成功导入 ${wallets.length} 个钱包地址`, 'success');
    };

    reader.readAsText(file);
  };

  // 日志组件
  const LogsPanel = () => (
    <div className="bg-white shadow-md rounded-lg p-6 mb-4">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-medium text-black">操作日志</h3>
        <div className="flex space-x-2">
          <button
            onClick={() => setShowLogs(!showLogs)}
            className="text-sm text-blue-500 hover:text-blue-700"
          >
            {showLogs ? '隐藏' : '显示'}
          </button>
          <button
            onClick={clearLogs}
            className="text-sm text-red-500 hover:text-red-700"
          >
            清空
          </button>
        </div>
      </div>
      
      {showLogs && (
        <div className="border rounded-lg bg-gray-50 h-[200px] overflow-y-auto p-2">
          {logs.length === 0 ? (
            <div className="text-center text-gray-500 py-4">暂无日志</div>
          ) : (
            <div className="space-y-1">
              {sortLogsByExactTimeDesc(logs).map(log => (
                <div 
                  key={log.id} 
                  className={`text-sm p-1 rounded ${
                    log.type === 'error' ? 'bg-red-100 text-red-800' : 
                    log.type === 'success' ? 'bg-green-100 text-green-800' : 
                    log.type === 'warning' ? 'bg-yellow-100 text-yellow-800' : 
                    'bg-blue-50 text-blue-800'
                  }`}
                >
                  <span className="text-xs text-gray-500 mr-1">[{log.time}]</span>
                  {log.message}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-6 text-black">Disperse 分发工具</h1>
      
      <div className="flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4">
        {/* 导航部分 */}
        <div className="w-full md:w-1/3">
          {/* 网络部分 - 添加GAS信息 */}
          <div className="bg-white shadow-md rounded-lg p-6 mb-4">
            <h3 className="text-lg font-medium mb-4 text-black">网络</h3>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-sm text-black">当前网络</p>
                <p className="font-medium text-black">{networkName}</p>
              </div>
              <button
                onClick={() => setShowRpcModal(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
              >
                更改 RPC
              </button>
            </div>
            
            {/* 添加GAS信息显示 */}
            {provider && (
              <div className="mt-2 p-3 bg-gray-50 rounded-md">
                <div className="flex justify-between items-center mb-1">
                  <h4 className="text-sm font-medium text-black">实时GAS (每3秒更新)</h4>
                  {gasInfo.isLoading && (
                    <svg className="animate-spin h-4 w-4 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div className="bg-blue-50 p-2 rounded">
                    <p className="text-xs text-gray-600">Base Fee</p>
                    <p className="font-bold text-black">{gasInfo.baseFee} <span className="text-xs">gwei</span></p>
                  </div>
                  <div className="bg-purple-50 p-2 rounded">
                    <p className="text-xs text-gray-600">Priority</p>
                    <p className="font-bold text-black">{gasInfo.priorityFee} <span className="text-xs">gwei</span></p>
                  </div>
                  <div className="bg-green-50 p-2 rounded">
                    <p className="text-xs text-gray-600">Total</p>
                    <p className="font-bold text-black">{gasInfo.totalGas} <span className="text-xs">gwei</span></p>
                  </div>
                </div>
              </div>
            )}
          </div>
          
          {/* 添加币种选择部分 */}
          <div className="bg-white shadow-md rounded-lg p-6 mb-4">
            <h3 className="text-lg font-medium mb-4 text-black">代币设置</h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-black mb-1">
                代币类型
              </label>
              <select
                value={selectedToken}
                onChange={(e) => setSelectedToken(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 text-black"
              >
                <option value="native">原生代币 ({networkName})</option>
                <option value="custom">自定义代币</option>
              </select>
            </div>
            
            {selectedToken === 'custom' && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-black mb-1">
                  代币地址
                </label>
                <div className="flex">
                  <input
                    type="text"
                    value={customTokenAddress}
                    onChange={(e) => setCustomTokenAddress(e.target.value)}
                    className="flex-1 border border-gray-300 rounded-l-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 text-black"
                    placeholder="0x..."
                  />
                  <button
                    onClick={loadCustomToken}
                    className="bg-blue-600 text-white px-4 py-2 rounded-r-md hover:bg-blue-700 transition-colors"
                    disabled={!customTokenAddress || !ethers.isAddress(customTokenAddress)}
                  >
                    加载
                  </button>
                </div>
                {customTokenInfo && (
                  <div className="mt-2 p-2 bg-blue-50 rounded-md text-black">
                    <p className="text-sm"><span className="font-medium">名称:</span> {customTokenInfo.name}</p>
                    <p className="text-sm"><span className="font-medium">符号:</span> {customTokenInfo.symbol}</p>
                    <p className="text-sm"><span className="font-medium">精度:</span> {customTokenInfo.decimals}</p>
                  </div>
                )}
              </div>
            )}
          </div>
          
          {/* 添加 Disperse 合约选择部分 */}
          <div className="bg-white shadow-md rounded-lg p-6 mb-4">
            <h3 className="text-lg font-medium mb-4 text-black">Disperse 合约设置</h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-black mb-1">
                合约类型
              </label>
              <select
                value={disperseContractType}
                onChange={(e) => handleDisperseContractChange(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 text-black"
              >
                <option value="default">默认合约</option>
                <option value="custom">自定义合约</option>
              </select>
            </div>
            
            {disperseContractType === 'custom' ? (
              <div className="mb-4">
                <label className="block text-sm font-medium text-black mb-1">
                  合约地址
                </label>
                <div className="flex">
                  <input
                    type="text"
                    value={customDisperseAddress}
                    onChange={(e) => setCustomDisperseAddress(e.target.value)}
                    className="flex-1 border border-gray-300 rounded-l-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 text-black"
                    placeholder="0x..."
                  />
                  <button
                    onClick={handleSetCustomDisperseAddress}
                    className="bg-blue-600 text-white px-4 py-2 rounded-r-md hover:bg-blue-700 transition-colors"
                    disabled={!customDisperseAddress || !ethers.isAddress(customDisperseAddress)}
                  >
                    使用
                  </button>
                </div>
                
                {/* 添加设置成功后的显示 */}
                {disperseStatus && disperseStatus.type === 'success' && (
                  <div className="mt-2 p-2 bg-green-50 rounded-md">
                    <p className="text-sm text-green-700">
                      <span className="font-medium">当前使用的合约:</span> {disperseAddress}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-2 bg-blue-50 rounded-md text-black">
                <p className="text-sm break-all"><span className="font-medium">当前合约:</span> {disperseAddress}</p>
              </div>
            )}
          </div>
          
          {/* 修改分发功能部分 */}
          <div className="bg-white shadow-md rounded-lg p-6 mb-4">
            <h3 className="text-lg font-medium mb-4 text-black">开始分发</h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-black mb-1">
                单个钱包分发金额
              </label>
              <input
                type="text"
                value={singleAmount}
                onChange={handleSingleAmountChange}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 text-black"
                placeholder="输入单个钱包金额"
              />
              <p className="text-xs text-gray-500 mt-1">
                每个接收钱包将获得相同金额
              </p>
            </div>
            
            <div className="mb-4 p-3 bg-gray-50 rounded-md">
              <div className="flex justify-between">
                <span className="text-sm font-medium text-black">接收钱包数量:</span>
                <span className="text-sm text-black">{selectedToWallets.size}</span>
              </div>
              <div className="flex justify-between mt-1">
                <span className="text-sm font-medium text-black">总分发金额:</span>
                <span className="text-sm font-bold text-black">
                  {totalAmount} {customTokenInfo?.symbol || (networkName !== '未连接' ? networkName : 'ETH')}
                </span>
              </div>
            </div>
            
            <div className="mb-4">
              <label className="flex items-center mb-2">
                <input
                  type="checkbox"
                  checked={useCustomGas}
                  onChange={(e) => setUseCustomGas(e.target.checked)}
                  className="mr-2"
                />
                <span className="text-sm font-medium text-black">自定义 Gas</span>
              </label>
              
              {useCustomGas && (
                <div className="space-y-2 p-3 bg-gray-50 rounded-md">
                  <div>
                    <label className="text-sm text-black">Gas 限制</label>
                    <input
                      type="number"
                      value={customGasLimit}
                      onChange={(e) => setCustomGasLimit(e.target.value)}
                      className="w-full border rounded px-3 py-2 text-black mt-1"
                      placeholder="300000"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-black">最大 Gas 费用 (Gwei)</label>
                    <input
                      type="number"
                      value={customMaxFeePerGas}
                      onChange={(e) => setCustomMaxFeePerGas(e.target.value)}
                      className="w-full border rounded px-3 py-2 text-black mt-1"
                      placeholder="输入 Gas 费用"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-black">优先费用 (Gwei)</label>
                    <input
                      type="number"
                      value={customMaxPriorityFee}
                      onChange={(e) => setCustomMaxPriorityFee(e.target.value)}
                      className="w-full border rounded px-3 py-2 text-black mt-1"
                      placeholder="输入优先费用"
                    />
                  </div>
                </div>
              )}
            </div>
            
            <button
              onClick={handleDisperse}
              disabled={isDispersing || !singleAmount || selectedFromWallets.size === 0 || selectedToWallets.size === 0 || !provider}
              className="w-full px-4 py-3 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors disabled:opacity-50 disabled:bg-gray-400"
            >
              {isDispersing ? '分发中...' : '开始分发'}
            </button>
            
            {disperseStatus && (
              <div className={`mt-4 p-3 rounded-md ${
                disperseStatus.type === 'error' ? 'bg-red-100 text-red-700' : 
                disperseStatus.type === 'success' ? 'bg-green-100 text-green-700' : 
                'bg-blue-100 text-blue-700'
              }`}>
                <p className="text-sm">{disperseStatus.message}</p>
                {disperseStatus.txHash && (
                  <button
                    onClick={() => window.open(getTxExplorerUrl(chainId, disperseStatus.txHash), '_blank')}
                    className="text-sm underline mt-1"
                  >
                    查看交易
                  </button>
                )}
              </div>
            )}
          </div>
          
          {/* 日志组件 - 移到最下面 */}
          <LogsPanel />
        </div>
        
        {/* 钱包列表部分 */}
        <div className="w-full md:w-2/3">
          <div className="mb-4">
            <WalletTable
              title="转出钱包"
              wallets={wallets}
              selectedWallets={selectedFromWallets}
              onSelectWallet={setSelectedFromWallets}
              networkName={networkName}
              customTokenInfo={customTokenInfo}
              onQueryBalance={queryBalance}
              singleSelect={true}
              selectedToken={selectedToken}
            />
          </div>
          
          {/* 修改导入钱包按钮的样式和位置 */}
          <div className="flex mb-4">
            <button
              onClick={() => {
                setUseImportedWallets(!useImportedWallets);
                setSelectedToWallets(new Set());
                if (!useImportedWallets) {
                  setImportedWallets([]);
                }
              }}
              className={`px-4 py-2 rounded-md ${
                useImportedWallets 
                  ? 'bg-blue-500 text-white hover:bg-blue-600' 
                  : 'border border-blue-500 text-blue-500 hover:bg-blue-50'
              }`}
            >
              {useImportedWallets ? '使用常规钱包' : '使用导入钱包'}
            </button>
          </div>
          
          <div>
            {useImportedWallets ? (
              <div className="border rounded-lg overflow-hidden">
                <div className="bg-gray-50 px-4 py-2 border-b flex justify-between items-center">
                  <h3 className="text-lg font-semibold text-black">接收钱包</h3>
                  <div className="flex items-center space-x-2">
                    <input
                      type="file"
                      accept=".csv,.txt"
                      onChange={handleCsvImport}
                      className="hidden"
                      id="csv-import"
                    />
                    <label
                      htmlFor="csv-import"
                      className="px-4 py-2 bg-green-500 text-white rounded-md cursor-pointer hover:bg-green-600"
                    >
                      导入CSV文件
                    </label>
                    {importedWallets.length > 0 && (
                      <button
                        onClick={() => {
                          setImportedWallets([]);
                          setSelectedToWallets(new Set());
                        }}
                        className="px-4 py-2 bg-red-500 text-white rounded-md hover:bg-red-600"
                      >
                        清空导入
                      </button>
                    )}
                  </div>
                </div>
                <WalletTable
                  title=""
                  wallets={importedWallets}
                  selectedWallets={selectedToWallets}
                  onSelectWallet={handleSelectToWallets}
                  networkName={networkName}
                  customTokenInfo={customTokenInfo}
                  onQueryBalance={queryBalance}
                  selectedToken={selectedToken}
                />
              </div>
            ) : (
              <WalletTable
                title="接收钱包"
                wallets={wallets}
                selectedWallets={selectedToWallets}
                onSelectWallet={handleSelectToWallets}
                networkName={networkName}
                customTokenInfo={customTokenInfo}
                onQueryBalance={queryBalance}
                selectedToken={selectedToken}
              />
            )}
          </div>
        </div>
      </div>

      {/* RPC模态框 */}
      <RpcModal
        isOpen={showRpcModal}
        onClose={() => setShowRpcModal(false)}
        currentRpcUrl={rpcUrl}
        onConnect={handleRpcConnect}
      />
    </div>
  );
}

export default Disperse;
