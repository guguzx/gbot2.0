import { useState, useCallback, useEffect } from 'react';
import { ethers } from 'ethers';
import { STORAGE_KEYS, NETWORK_NAMES } from '../utils/constants';

/**
 * RPC 连接 Hook
 * @param {boolean} autoConnect - 是否自动连接上次使用的 RPC
 * @returns {Object} { provider, rpcUrl, networkName, chainId, isConnected, connect, disconnect }
 */
const useRpc = (autoConnect = true) => {
  const [provider, setProvider] = useState(null);
  const [rpcUrl, setRpcUrl] = useState('');
  const [networkName, setNetworkName] = useState('未连接');
  const [chainId, setChainId] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState(null);

  // 连接 RPC
  const connect = useCallback(async (url) => {
    if (!url) {
      setError('请输入 RPC URL');
      return false;
    }

    setIsConnecting(true);
    setError(null);

    try {
      const newProvider = new ethers.JsonRpcProvider(url);
      const network = await newProvider.getNetwork();
      const blockNumber = await newProvider.getBlockNumber();
      
      const id = Number(network.chainId);
      const name = NETWORK_NAMES[id] || network.name || `Chain ${id}`;
      
      setProvider(newProvider);
      setRpcUrl(url);
      setNetworkName(name);
      setChainId(id);
      setIsConnected(true);
      
      // 保存到 localStorage
      localStorage.setItem(STORAGE_KEYS.LAST_RPC_URL, url);
      
      console.log(`RPC 连接成功: ${name}, 区块: ${blockNumber}`);
      return true;
    } catch (err) {
      console.error('RPC 连接失败:', err);
      setError(err.message || '连接失败');
      setIsConnected(false);
      return false;
    } finally {
      setIsConnecting(false);
    }
  }, []);

  // 断开连接
  const disconnect = useCallback(() => {
    setProvider(null);
    setRpcUrl('');
    setNetworkName('未连接');
    setChainId(null);
    setIsConnected(false);
    setError(null);
    localStorage.removeItem(STORAGE_KEYS.LAST_RPC_URL);
  }, []);

  // 自动连接上次使用的 RPC
  useEffect(() => {
    if (autoConnect) {
      const savedUrl = localStorage.getItem(STORAGE_KEYS.LAST_RPC_URL);
      if (savedUrl) {
        connect(savedUrl);
      }
    }
  }, [autoConnect, connect]);

  return {
    provider,
    rpcUrl,
    networkName,
    chainId,
    isConnected,
    isConnecting,
    error,
    connect,
    disconnect,
    setProvider,
    setRpcUrl,
    setNetworkName
  };
};

export default useRpc;
