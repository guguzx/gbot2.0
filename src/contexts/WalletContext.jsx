import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import { STORAGE_KEYS, NETWORK_NAMES } from '../utils/constants';

// 创建 Context
const WalletContext = createContext(null);

/**
 * 钱包 Provider 组件
 */
export const WalletProvider = ({ children }) => {
  // 钱包列表
  const [wallets, setWallets] = useState([]);
  
  // RPC 相关状态
  const [provider, setProvider] = useState(null);
  const [rpcUrl, setRpcUrl] = useState('');
  const [networkName, setNetworkName] = useState('未连接');
  const [chainId, setChainId] = useState(null);
  const [isConnected, setIsConnected] = useState(false);

  // 加载钱包数据
  useEffect(() => {
    const loadWallets = () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.WALLETS);
        if (saved) {
          const parsed = JSON.parse(saved);
          setWallets(parsed);
        }
      } catch (err) {
        console.error('加载钱包数据失败:', err);
      }
    };
    loadWallets();
  }, []);

  // 自动连接上次使用的 RPC
  useEffect(() => {
    const autoConnect = async () => {
      const savedUrl = localStorage.getItem(STORAGE_KEYS.LAST_RPC_URL);
      if (savedUrl) {
        try {
          const newProvider = new ethers.JsonRpcProvider(savedUrl);
          const network = await newProvider.getNetwork();
          const id = Number(network.chainId);
          const name = NETWORK_NAMES[id] || network.name || `Chain ${id}`;
          
          setProvider(newProvider);
          setRpcUrl(savedUrl);
          setNetworkName(name);
          setChainId(id);
          setIsConnected(true);
        } catch (err) {
          console.error('自动连接 RPC 失败:', err);
          localStorage.removeItem(STORAGE_KEYS.LAST_RPC_URL);
        }
      }
    };
    autoConnect();
  }, []);

  // 保存钱包数据到 localStorage
  const saveWallets = useCallback((newWallets) => {
    setWallets(newWallets);
    localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify(newWallets));
  }, []);

  // 添加钱包
  const addWallet = useCallback((wallet) => {
    setWallets(prev => {
      // 检查是否已存在
      if (prev.some(w => w.address.toLowerCase() === wallet.address.toLowerCase())) {
        console.warn('钱包已存在:', wallet.address);
        return prev;
      }
      const newWallets = [...prev, wallet];
      localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify(newWallets));
      return newWallets;
    });
  }, []);

  // 删除钱包
  const removeWallet = useCallback((address) => {
    setWallets(prev => {
      const newWallets = prev.filter(w => w.address.toLowerCase() !== address.toLowerCase());
      localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify(newWallets));
      return newWallets;
    });
  }, []);

  // 批量删除钱包
  const removeWallets = useCallback((addresses) => {
    const addressSet = new Set(addresses.map(a => a.toLowerCase()));
    setWallets(prev => {
      const newWallets = prev.filter(w => !addressSet.has(w.address.toLowerCase()));
      localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify(newWallets));
      return newWallets;
    });
  }, []);

  // 更新钱包信息
  const updateWallet = useCallback((address, data) => {
    setWallets(prev => {
      const newWallets = prev.map(w => 
        w.address.toLowerCase() === address.toLowerCase() 
          ? { ...w, ...data }
          : w
      );
      localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify(newWallets));
      return newWallets;
    });
  }, []);

  // 批量更新钱包余额
  const updateBalances = useCallback((balanceMap) => {
    setWallets(prev => {
      const newWallets = prev.map(w => {
        const balance = balanceMap[w.address.toLowerCase()];
        return balance !== undefined ? { ...w, balance } : w;
      });
      localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify(newWallets));
      return newWallets;
    });
  }, []);

  // 刷新所有钱包余额
  const refreshBalances = useCallback(async () => {
    if (!provider || wallets.length === 0) return;

    const balanceMap = {};
    
    // 分批查询
    const batchSize = 5;
    for (let i = 0; i < wallets.length; i += batchSize) {
      const batch = wallets.slice(i, i + batchSize);
      await Promise.all(batch.map(async (wallet) => {
        try {
          const balance = await provider.getBalance(wallet.address);
          balanceMap[wallet.address.toLowerCase()] = ethers.formatEther(balance);
        } catch (err) {
          console.error('查询余额失败:', wallet.address, err);
        }
      }));
    }

    updateBalances(balanceMap);
  }, [provider, wallets, updateBalances]);

  // 连接 RPC
  const connectRpc = useCallback(async (url) => {
    try {
      const newProvider = new ethers.JsonRpcProvider(url);
      const network = await newProvider.getNetwork();
      const id = Number(network.chainId);
      const name = NETWORK_NAMES[id] || network.name || `Chain ${id}`;
      
      setProvider(newProvider);
      setRpcUrl(url);
      setNetworkName(name);
      setChainId(id);
      setIsConnected(true);
      
      localStorage.setItem(STORAGE_KEYS.LAST_RPC_URL, url);
      return { success: true, networkName: name };
    } catch (err) {
      console.error('RPC 连接失败:', err);
      return { success: false, error: err.message };
    }
  }, []);

  // 断开 RPC
  const disconnectRpc = useCallback(() => {
    setProvider(null);
    setRpcUrl('');
    setNetworkName('未连接');
    setChainId(null);
    setIsConnected(false);
    localStorage.removeItem(STORAGE_KEYS.LAST_RPC_URL);
  }, []);

  // 获取钱包（从 localStorage 重新读取，确保数据最新）
  const getWallets = useCallback(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.WALLETS);
      return saved ? JSON.parse(saved) : [];
    } catch (err) {
      console.error('读取钱包数据失败:', err);
      return wallets;
    }
  }, [wallets]);

  const value = {
    // 钱包相关
    wallets,
    setWallets: saveWallets,
    addWallet,
    removeWallet,
    removeWallets,
    updateWallet,
    updateBalances,
    refreshBalances,
    getWallets,
    
    // RPC 相关
    provider,
    rpcUrl,
    networkName,
    chainId,
    isConnected,
    connectRpc,
    disconnectRpc,
    setProvider,
    setRpcUrl,
    setNetworkName
  };

  return (
    <WalletContext.Provider value={value}>
      {children}
    </WalletContext.Provider>
  );
};

/**
 * 使用钱包 Context 的 Hook
 */
export const useWalletContext = () => {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error('useWalletContext must be used within a WalletProvider');
  }
  return context;
};

// 导出 Context 供兼容使用
export { WalletContext };
export default WalletContext;
