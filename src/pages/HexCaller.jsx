import React, { useState, useEffect, useRef, useCallback, useReducer, useMemo } from 'react';
import { ethers } from 'ethers';
import { 
  Settings, 
  ArrowRight, 
  RefreshCw,
  CheckCircle2
} from 'lucide-react';
import BigNumber from 'bignumber.js';

import RpcModal from '../components/common/RpcModal';
import { decryptPrivateKey, getEncryptionPassphrase } from '../utils/crypto';
import { STORAGE_KEYS } from '../utils/constants';
import { isPositive } from '../utils/precision';
import { getTxExplorerUrl } from '../utils/explorer';
import { decryptBatchInWorker } from '../utils/cryptoWorkerClient';
import {
  buildGasOverrides,
  isNonceError,
  isAmbiguousBroadcastError
} from '../utils/evmTx';
import { createLogEntry } from '../utils/logs';

const getWallets = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.WALLETS);
    return saved ? JSON.parse(saved) : [];
  } catch (err) {
    console.error('Failed to load wallets:', err);
    return [];
  }
};

function HexCaller() {
  const MAX_LOG_ENTRIES = 1200;
  const LOG_FLUSH_INTERVAL_MS = 80;
  const PROGRESS_FLUSH_INTERVAL_MS = 100;

  const [wallets, setWallets] = useState(() => getWallets());
  const [provider, setProvider] = useState(null);
  const [rpcUrl, setRpcUrl] = useState(() => localStorage.getItem(STORAGE_KEYS.LAST_RPC_URL) || '');
  const [networkName, setNetworkName] = useState('');
  const [chainId, setChainId] = useState(1);
  const [selectedWallets, setSelectedWallets] = useState([]);
  const [contractAddress, setContractAddress] = useState('');
  const [hexData, setHexData] = useState('');
  const [sendValue, setSendValue] = useState('0');
  const [batchSize, setBatchSize] = useState(10);
  const [interval, setIntervalValue] = useState(1);
  const [autoGas, setAutoGas] = useState(true);
  const [simulatePreflight, setSimulatePreflight] = useState(false);
  const [baseGas, setBaseGas] = useState('');
  const [priorityGas, setPriorityGas] = useState('');
  const [gasLimit, setGasLimit] = useState('200000');
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showRpcModal, setShowRpcModal] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, failed: 0 });
  
  const [gasInfo, dispatchGasInfo] = useReducer((state, action) => {
    switch (action.type) {
      case 'LOADING':
        return { ...state, isLoading: true };
      case 'SUCCESS':
        return { ...action.payload, isLoading: false, timestamp: Date.now() };
      case 'ERROR':
        return { baseFee: "Error", priorityFee: "Error", totalGas: "Error", isLoading: false, timestamp: Date.now() };
      default:
        return state;
    }
  }, {
    baseFee: '0',
    priorityFee: '0',
    totalGas: '0',
    isLoading: false,
    timestamp: Date.now()
  });
  
  const [gasUpdateCount, setGasUpdateCount] = useState(0);
  const gasWorkerRef = useRef(null);
  const logQueueRef = useRef([]);
  const logFlushTimerRef = useRef(null);
  const progressDeltaRef = useRef({ current: 0, failed: 0 });
  const progressFlushTimerRef = useRef(null);
  
  // Gas query helper
  const queryCurrentGas = useCallback(async () => {
    if (!provider) return;
    
    try {
      dispatchGasInfo({ type: 'LOADING' });
      
      const feeData = await provider.getFeeData();
      let baseFee = null;
      let priorityFee = null;
      let totalGas = null;
      
      if (feeData.maxFeePerGas && feeData.maxPriorityFeePerGas) {
        try {
          const block = await provider.getBlock("latest");
          baseFee = block.baseFeePerGas;
          priorityFee = feeData.maxPriorityFeePerGas;
          totalGas = baseFee + priorityFee;
          const minTotalGas = priorityFee * BigInt(110) / BigInt(100);
          if (totalGas <= minTotalGas) {
            totalGas = minTotalGas;
          }
        } catch (blockError) {
          console.error('获取区块信息失败:', blockError);
        }
      }
      
      if (!baseFee && feeData.gasPrice) {
        baseFee = feeData.gasPrice;
        priorityFee = BigInt(0);
        totalGas = feeData.gasPrice;
      }
      
      dispatchGasInfo({
        type: 'SUCCESS',
        payload: {
          baseFee: baseFee ? new BigNumber(baseFee.toString()).dividedBy(new BigNumber(10).pow(9)).toFixed(6) : "N/A",
          priorityFee: priorityFee ? new BigNumber(priorityFee.toString()).dividedBy(new BigNumber(10).pow(9)).toFixed(6) : "N/A", 
          totalGas: totalGas ? new BigNumber(totalGas.toString()).dividedBy(new BigNumber(10).pow(9)).toFixed(6) : "N/A",
        }
      });
      
      setGasUpdateCount(prev => prev + 1);
      return true;
    } catch (err) {
      console.error('[Gas 查询错误]', err);
      dispatchGasInfo({ type: 'ERROR' });
      return false;
    }
  }, [provider]);
  
  // Gas polling lifecycle
  const startGasMonitoring = useCallback(() => {
    if (!provider || !autoGas) return;
    
    if (gasWorkerRef.current) {
      clearTimeout(gasWorkerRef.current);
      gasWorkerRef.current = null;
    }
    
    const monitorGas = () => {
      queryCurrentGas().finally(() => {
        if (provider && autoGas) {
          gasWorkerRef.current = setTimeout(() => {
            requestAnimationFrame(monitorGas);
          }, 10000);
        }
      });
    };
    
    monitorGas();
    
    return () => {
      if (gasWorkerRef.current) {
        clearTimeout(gasWorkerRef.current);
        gasWorkerRef.current = null;
      }
    };
  }, [provider, autoGas, queryCurrentGas]);
  
  useEffect(() => {
    const cleanup = startGasMonitoring();
    return cleanup;
  }, [startGasMonitoring]);

  // RPC connect handler
  const handleRpcConnect = async (url, newProvider, networkName) => {
    setProvider(newProvider);
    setRpcUrl(url);
    setNetworkName(networkName);
    localStorage.setItem(STORAGE_KEYS.LAST_RPC_URL, url);
    setShowRpcModal(false);

    try {
      const network = await newProvider.getNetwork();
      setChainId(Number(network.chainId || 1));
    } catch (err) {
      console.error('Failed to detect chain id:', err);
      setChainId(1);
    }

    if (autoGas) {
      queryCurrentGas();
    }
  };

  const flushQueuedLogs = useCallback(() => {
    if (logFlushTimerRef.current) {
      clearTimeout(logFlushTimerRef.current);
      logFlushTimerRef.current = null;
    }

    if (logQueueRef.current.length === 0) return;
    const queued = logQueueRef.current;
    logQueueRef.current = [];

    setLogs(prev => {
      const merged = [...queued, ...prev];
      return merged.slice(0, MAX_LOG_ENTRIES);
    });
  }, []);

  const addLog = useCallback((message, type = 'info', txHash = '', category = 'send') => {
    const newLog = createLogEntry({
      message,
      type,
      txHash,
      category
    });

    logQueueRef.current.push(newLog);
    if (!logFlushTimerRef.current) {
      logFlushTimerRef.current = setTimeout(flushQueuedLogs, LOG_FLUSH_INTERVAL_MS);
    }

    if (logQueueRef.current.length >= 50) {
      flushQueuedLogs();
    }
  }, [flushQueuedLogs]);

  const flushProgressUpdates = useCallback(() => {
    if (progressFlushTimerRef.current) {
      clearTimeout(progressFlushTimerRef.current);
      progressFlushTimerRef.current = null;
    }

    const delta = progressDeltaRef.current;
    if (delta.current === 0 && delta.failed === 0) return;

    progressDeltaRef.current = { current: 0, failed: 0 };
    setProgress(prev => ({
      ...prev,
      current: prev.current + delta.current,
      failed: prev.failed + delta.failed
    }));
  }, []);

  const queueProgressUpdate = useCallback((currentDelta = 0, failedDelta = 0) => {
    progressDeltaRef.current.current += currentDelta;
    progressDeltaRef.current.failed += failedDelta;

    if (!progressFlushTimerRef.current) {
      progressFlushTimerRef.current = setTimeout(flushProgressUpdates, PROGRESS_FLUSH_INTERVAL_MS);
    }
  }, [flushProgressUpdates]);

  const refreshBalances = async () => {
    if (!provider) return;
    setIsLoading(true);

    try {
      const currentWallets = getWallets();
      const updatedWallets = await Promise.all(
        currentWallets.map(async wallet => {
          const balanceWei = await provider.getBalance(wallet.address);
          const balanceEth = new BigNumber(balanceWei.toString()).dividedBy(new BigNumber(10).pow(18)).toString();
          return {
            ...wallet,
            balance: balanceEth,
            displayBalance: new BigNumber(balanceEth).toFixed(6)
          };
        })
      );
      
      localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify(updatedWallets));
      setWallets(updatedWallets);
      addLog('余额刷新成功', 'success', '', 'send');
    } catch (err) {
      console.error('刷新余额失败:', err);
      addLog('刷新余额失败: ' + err.message, 'error', '', 'send');
    } finally {
      setIsLoading(false);
    }
  };

  const refreshSelectedBalances = async () => {
    if (!provider) return;
    if (selectedWallets.length === 0) {
      addLog('请先选择钱包', 'error', '', 'send');
      return;
    }
    
    setIsLoading(true);

    try {
      const currentWallets = getWallets();
      const selectedWalletObjects = currentWallets.filter(w => selectedWallets.includes(w.address));
      
      const updatedSelectedWallets = await Promise.all(
        selectedWalletObjects.map(async wallet => {
          const balanceWei = await provider.getBalance(wallet.address);
          const balanceEth = new BigNumber(balanceWei.toString()).dividedBy(new BigNumber(10).pow(18)).toString();
          return {
            ...wallet,
            balance: balanceEth,
            displayBalance: new BigNumber(balanceEth).toFixed(6)
          };
        })
      );
      
      const updatedWallets = currentWallets.map(wallet => {
        const updatedWallet = updatedSelectedWallets.find(uw => uw.address === wallet.address);
        return updatedWallet || wallet;
      });
      
      localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify(updatedWallets));
      setWallets(updatedWallets);
      addLog(`已刷新 ${selectedWallets.length} 个选中钱包的余额`, 'success', '', 'send');
    } catch (err) {
      console.error('刷新选中钱包余额失败:', err);
      addLog('刷新选中钱包余额失败: ' + err.message, 'error', '', 'send');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleWallet = (address) => {
    setSelectedWallets(prev => {
      if (prev.includes(address)) {
        return prev.filter(a => a !== address);
      } else {
        return [...prev, address];
      }
    });
  };

  // Normalize HEX input
  const formatHexData = (value) => {
    let formatted = value.trim();
    if (formatted && !formatted.startsWith('0x')) {
      formatted = '0x' + formatted;
    }
    return formatted;
  };

  const validateInput = () => {
    if (!provider) {
      addLog('请先连接 RPC', 'error', '', 'send');
      return false;
    }
    const normalizedContractAddress = contractAddress.trim();
    if (!normalizedContractAddress || !ethers.isAddress(normalizedContractAddress)) {
      addLog('请输入有效的合约地址', 'error', '', 'send');
      return false;
    }
    if (normalizedContractAddress !== contractAddress) {
      setContractAddress(normalizedContractAddress);
    }
    
    const cleanHexData = formatHexData(hexData);
    if (!cleanHexData) {
      addLog('请输入 HEX 数据', 'error', '', 'send');
      return false;
    }
    if (cleanHexData !== hexData) {
      setHexData(cleanHexData);
    }
    
    if (!selectedWallets.length) {
      addLog('请至少选择一个钱包', 'error', '', 'send');
      return false;
    }
    if (!autoGas) {
      if (!baseGas || !priorityGas) {
        addLog('请输入完整的 Gas 设置', 'error', '', 'send');
        return false;
      }
      const baseGasValue = new BigNumber(String(baseGas).trim());
      const priorityGasValue = new BigNumber(String(priorityGas).trim());
      if (
        !baseGasValue.isFinite()
        || !priorityGasValue.isFinite()
        || baseGasValue.isNaN()
        || priorityGasValue.isNaN()
        || baseGasValue.lte(0)
        || priorityGasValue.lt(0)
      ) {
        addLog('Gas 参数必须是有效数字（Base > 0，Priority >= 0）', 'error', '', 'send');
        return false;
      }
    }
    if (!/^\d+$/.test(String(gasLimit).trim()) || BigInt(String(gasLimit).trim()) < 21000n) {
      addLog('Gas Limit 必须是大于等于 21000 的整数', 'error', '', 'send');
      return false;
    }
    return true;
  };

  const parseTxHash = async (txHash) => {
    if (!provider) {
      addLog('请先连接 RPC', 'error', '', 'send');
      return false;
    }
  
    try {
      if (!txHash.match(/^0x([A-Fa-f0-9]{64})$/)) {
        addLog('无效的交易哈希格式', 'error', '', 'response');
        return false;
      }
  
      addLog('正在获取交易数据...', 'pending', '', 'send');
      const tx = await provider.getTransaction(txHash);
      
      if (!tx) {
        addLog('未找到交易数据', 'error', '', 'response');
        return false;
      }
  
      setContractAddress(tx.to || '');
      setHexData(tx.data || '');
      const valueInWei = (tx.value || BigInt(0)).toString();
      const valueInEther = new BigNumber(valueInWei).dividedBy(new BigNumber(10).pow(18)).toString();
      setSendValue(valueInEther);
  
      addLog('交易数据已自动填充', 'success', txHash, 'response');
      return true;
    } catch (error) {
      console.error('解析交易失败:', error);
      addLog('解析交易失败: ' + error.message, 'error', '', 'response');
      return false;
    }
  };
  
  const handleHexPaste = async (e) => {
    e.preventDefault();
    const pastedText = e.clipboardData.getData('text').trim();
    const isTxParsed = await parseTxHash(pastedText);
    if (!isTxParsed) {
      setHexData(formatHexData(pastedText));
    }
  };

  const safeEtherToWei = (etherValue) => {
    const valueStr = String(etherValue).trim();
    if (!valueStr || valueStr === '0') {
      return BigInt(0);
    }
    
    try {
      return ethers.parseEther(valueStr);
    } catch (e) {
      console.error('ETH 转 Wei 失败:', e);
      // 如果 ethers 解析失败，进行手动处理
      const parts = valueStr.split('.');
      const integerPart = parts[0] || '0';
      let decimalPart = parts.length > 1 ? parts[1] : '';
      
      if (decimalPart.length > 18) {
        decimalPart = decimalPart.substring(0, 18);
      }
      
      const paddedDecimal = decimalPart.padEnd(18, '0');
      
      const integerInWei = BigInt(integerPart) * (10n ** 18n);
      const decimalInWei = BigInt(paddedDecimal);
      
      return integerInWei + decimalInWei;
    }
  };

  const getErrorMessage = (error) => {
    return error?.shortMessage
      || error?.reason
      || error?.info?.error?.message
      || error?.message
      || '未知错误';
  };

  const executeTransaction = async (wallet, preparedSigner = null, sharedFeeData = null) => {
    try {
      const signer = preparedSigner || (() => {
        const decryptedPrivateKey = decryptPrivateKey(wallet.privateKey);
        return new ethers.Wallet(decryptedPrivateKey, provider);
      })();
      let nonce = await provider.getTransactionCount(wallet.address, 'pending');
      
      let cleanHexData = formatHexData(hexData);
      if (cleanHexData.includes('&')) {
        const walletAddressWithoutPrefix = wallet.address.slice(2).toLowerCase();
        cleanHexData = cleanHexData.replace('&', walletAddressWithoutPrefix);
      }
      
      const cleanAddress = contractAddress.trim();
      const resolvedGasLimit = BigInt(String(gasLimit).trim() || '200000');
      
      const feeData = sharedFeeData || await provider.getFeeData();
      const gasSettings = buildGasOverrides({
        feeData,
        autoGas,
        baseGas,
        priorityGas,
        gasLimit: resolvedGasLimit,
        defaultGasLimit: resolvedGasLimit
      });
      
      let valueInWei;
      if (sendValue && isPositive(sendValue)) {
        valueInWei = safeEtherToWei(sendValue);
      } else {
        valueInWei = BigInt(0);
      }
      
      const createTx = (txNonce) => ({
        to: cleanAddress,
        data: cleanHexData,
        value: valueInWei,
        nonce: txNonce,
        ...gasSettings
      });

      const walletInfo = `${wallet.address.slice(0,6)}...${wallet.address.slice(-4)}`;
      let displayValue = sendValue;
      if (sendValue && isPositive(sendValue)) {
        try {
          displayValue = new BigNumber(sendValue).toFixed(6);
        } catch (e) {
          console.error('Failed to format send value:', e);
        }
      }

      if (simulatePreflight) {
        addLog(`${walletInfo} - 预执行模拟中`, 'pending', '', 'send');
        const tx = createTx(nonce);
        const simulationRequest = {
          from: wallet.address,
          to: tx.to,
          data: tx.data,
          value: tx.value,
          gasLimit: tx.gasLimit
        };
        if (tx.gasPrice !== undefined && tx.gasPrice !== null) {
          simulationRequest.gasPrice = tx.gasPrice;
        } else {
          if (tx.maxFeePerGas !== undefined && tx.maxFeePerGas !== null) {
            simulationRequest.maxFeePerGas = tx.maxFeePerGas;
          }
          if (tx.maxPriorityFeePerGas !== undefined && tx.maxPriorityFeePerGas !== null) {
            simulationRequest.maxPriorityFeePerGas = tx.maxPriorityFeePerGas;
          }
        }

        try {
          const simulatedGas = await provider.estimateGas(simulationRequest);
          await provider.call(simulationRequest);
          addLog(`${walletInfo} - 预执行模拟通过 (Gas: ${simulatedGas.toString()})`, 'success', '', 'send');
        } catch (simulationError) {
          throw new Error(`预执行模拟失败: ${getErrorMessage(simulationError)}`);
        }
      }
      
      addLog(`${walletInfo} - Sending transaction ${sendValue ? `(${displayValue} ETH)` : ''}`, 'pending', '', 'send');
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const transaction = await signer.sendTransaction(createTx(nonce));
          addLog(`${walletInfo} - Transaction sent`, 'success', transaction.hash, 'response');
          queueProgressUpdate(1, 0);
          return true;
        } catch (sendError) {
          const sendErrorMessage = getErrorMessage(sendError);
          if (isAmbiguousBroadcastError(sendErrorMessage)) {
            throw new Error('交易可能已进入内存池（already known/underpriced），为避免重复发送已停止自动重试，请先在浏览器确认。');
          }
          if (attempt === 0 && isNonceError(sendErrorMessage)) {
            nonce = await provider.getTransactionCount(wallet.address, 'pending');
            addLog(`${walletInfo} - 检测到 Nonce 冲突，刷新后重试`, 'warning', '', 'response');
            continue;
          }
          throw sendError;
        }
      }

      throw new Error('Nonce 冲突重试后仍失败');
    } catch (error) {
      const walletInfo = `${wallet.address.slice(0,6)}...${wallet.address.slice(-4)}`;
      const errorMessage = getErrorMessage(error);
      if (errorMessage.toLowerCase().includes('decryption') || errorMessage.includes('解密')) {
        addLog(`${walletInfo} - Private key decryption failed: ${errorMessage}`, 'error', '', 'response');
      } else {
        addLog(`${walletInfo} - Error: ${errorMessage}`, 'error', '', 'response');
      }
      queueProgressUpdate(0, 1);
      return false;
    }
  };
  
  const startBatch = async () => {
    if (!validateInput()) return;
    
    setIsLoading(true);
    setProgress({ current: 0, total: selectedWallets.length, failed: 0 });
    progressDeltaRef.current = { current: 0, failed: 0 };
    // Let loading/progress UI render before heavy prep starts.
    await new Promise(resolve => setTimeout(resolve, 0));
    const passphrase = getEncryptionPassphrase();

    const selectedWalletObjects = wallets.filter(w => selectedWallets.includes(w.address));
    
    for (let i = 0; i < selectedWalletObjects.length; i += batchSize) {
      const batch = selectedWalletObjects.slice(i, i + batchSize);
      const sharedFeeData = await provider.getFeeData();
      const decryptItems = batch.map(wallet => ({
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
          const walletInfo = `${item.id.slice(0,6)}...${item.id.slice(-4)}`;
          addLog(`${walletInfo} - Private key decryption failed: ${item.error}`, 'error', '', 'response');
          queueProgressUpdate(0, 1);
        });

      const preparedBatch = [];
      for (let j = 0; j < batch.length; j++) {
        const wallet = batch[j];
        const privateKey = keyByAddress.get(wallet.address);
        if (!privateKey) continue;
        preparedBatch.push({ wallet, signer: new ethers.Wallet(privateKey, provider) });

        // Periodically yield to avoid UI stutter on large batches.
        if (j % 8 === 7) {
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }

      await Promise.all(preparedBatch.map(({ wallet, signer }) => executeTransaction(wallet, signer, sharedFeeData)));
      flushProgressUpdates();
      flushQueuedLogs();
      
      if (i + batchSize < selectedWalletObjects.length) {
        await new Promise(r => setTimeout(r, interval * 1000));
      }
    }

    flushProgressUpdates();
    flushQueuedLogs();
    setIsLoading(false);
  };

  const getWalletGroups = () => {
    const groups = new Set(wallets.map(w => w.group || '默认'));
    return Array.from(groups);
  };

  const selectGroupWallets = (group) => {
    const groupWallets = wallets
      .filter(w => (w.group || '默认') === group)
      .map(w => w.address);
    
    setSelectedWallets(prev => {
      const isGroupSelected = groupWallets.every(addr => prev.includes(addr));
      if (isGroupSelected) {
        return prev.filter(addr => !groupWallets.includes(addr));
      } else {
        return [...new Set([...prev, ...groupWallets])];
      }
    });
  };

  useEffect(() => {
    const handleStorageChange = () => {
      setWallets(getWallets());
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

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
          localStorage.removeItem(STORAGE_KEYS.LAST_RPC_URL);
          setRpcUrl('');
          setProvider(null);
          setChainId(1);
        }
      }
    };
    connectLastRpc();
  }, []);

  const clearLogs = useCallback((category = 'all') => {
    logQueueRef.current = [];
    if (category === 'all') {
      setLogs([]);
    } else {
      setLogs(prev => prev.filter(log => log.category !== category));
    }
  }, []);

  useEffect(() => {
    return () => {
      if (logFlushTimerRef.current) clearTimeout(logFlushTimerRef.current);
      if (progressFlushTimerRef.current) clearTimeout(progressFlushTimerRef.current);
    };
  }, []);

  const sendLogs = useMemo(
    () => logs.filter(log => log.category === 'send').sort((a, b) => b.exactTime - a.exactTime),
    [logs]
  );

  const responseLogs = useMemo(
    () => logs.filter(log => log.category === 'response').sort((a, b) => b.exactTime - a.exactTime),
    [logs]
  );

  return (
    <div className="container mx-auto p-4">
      {/* Main settings */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center space-x-2">
            <h2 className="text-xl font-bold text-gray-900">HEX 调用</h2>
            <button
              onClick={() => {
                const hash = window.prompt('请输入交易哈希');
                if (hash) {
                  parseTxHash(hash);
                }
              }}
              className="ml-2 px-2 py-1 text-sm bg-gray-100 hover:bg-gray-200 rounded-md text-gray-700 flex items-center"
            >
              <span>导入交易</span>
            </button>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-700">
              {provider ? (
                <span className="flex items-center">
                  <CheckCircle2 className="w-4 h-4 mr-1 text-green-500" />
                  已连接 ({networkName})
                </span>
              ) : '未连接'}
            </span>
            <button
              onClick={() => setShowRpcModal(true)}
              className="p-2 hover:bg-gray-100 rounded-full"
            >
              <Settings className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              合约地址
            </label>
            <input
              type="text"
              value={contractAddress}
              onChange={(e) => setContractAddress(e.target.value)}
              onBlur={(e) => setContractAddress(e.target.value.trim())}
              className="w-full p-2 border rounded focus:ring-blue-500 focus:border-blue-500 text-gray-900"
              placeholder="输入合约地址"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              HEX 数据（可使用 `&` 自动替换为钱包地址，不含 0x）
            </label>
            <input
              type="text"
              value={hexData}
              onChange={(e) => setHexData(e.target.value)}
              onBlur={(e) => setHexData(formatHexData(e.target.value))}
              onPaste={handleHexPaste}
              className="w-full p-2 border rounded focus:ring-blue-500 focus:border-blue-500 text-gray-900"
              placeholder="输入 HEX 数据或粘贴交易哈希"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              发送金额 (ETH)
            </label>
            <input
              type="number"
              value={sendValue}
              onChange={(e) => setSendValue(e.target.value)}
              className="w-full p-2 border rounded focus:ring-blue-500 focus:border-blue-500 text-gray-900"
              placeholder="输入要发送的 ETH 数量"
              step="0.001"
              min="0"
            />
          </div>
        </div>

        <div className="mt-4 p-4 bg-gray-50 rounded-lg space-y-4">
          <div className="flex items-center space-x-4">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                每批数量
              </label>
              <input
                type="number"
                value={batchSize}
                onChange={(e) => setBatchSize(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full p-2 border rounded text-gray-900"
                min="1"
              />
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                间隔(秒)
              </label>
              <input
                type="number"
                value={interval}
                onChange={(e) => setIntervalValue(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-full p-2 border rounded text-gray-900"
                min="0"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center space-x-2 mb-2">
              <input
                type="checkbox"
                checked={autoGas}
                onChange={(e) => setAutoGas(e.target.checked)}
                className="rounded text-blue-600"
              />
              <span className="text-sm text-gray-700">自动 Gas</span>
            </label>

            <label className="flex items-center space-x-2 mb-2">
              <input
                type="checkbox"
                checked={simulatePreflight}
                onChange={(e) => setSimulatePreflight(e.target.checked)}
                className="rounded text-blue-600"
              />
              <span className="text-sm text-gray-700">发送前模拟预执行（eth_call + estimateGas）</span>
            </label>
            
            {autoGas && (
              <div className="text-sm text-gray-700">
                当前 Gas: Base {gasInfo.baseFee} + Priority {gasInfo.priorityFee} = {gasInfo.totalGas} Gwei
              </div>
            )}
          </div>

          {!autoGas && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs text-gray-600">Base Gas (Gwei)</label>
                <input
                  type="number"
                  value={baseGas}
                  onChange={(e) => setBaseGas(e.target.value)}
                  className="w-full p-2 border rounded text-gray-900"
                  placeholder="Base Gas"
                />
              </div>
              
              <div>
                <label className="block text-xs text-gray-600">Priority Gas (Gwei)</label>
                <input
                  type="number"
                  value={priorityGas}
                  onChange={(e) => setPriorityGas(e.target.value)}
                  className="w-full p-2 border rounded text-gray-900"
                  placeholder="Priority Gas"
                />
              </div>

              <div>
                <label className="block text-xs text-gray-600">Gas Limit</label>
                <input
                  type="number"
                  value={gasLimit}
                  onChange={(e) => setGasLimit(e.target.value)}
                  className="w-full p-2 border rounded text-gray-900"
                  placeholder="Gas Limit"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="mb-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-2">
              <h3 className="text-lg font-medium text-gray-900">选择钱包</h3>
              <button
                onClick={refreshSelectedBalances}
                disabled={isLoading || !provider || selectedWallets.length === 0}
                className="flex items-center px-2 py-1 bg-green-500 text-white rounded hover:bg-green-600 disabled:opacity-50 text-sm"
              >
                <RefreshCw className={`w-3 h-3 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
                刷新选中({selectedWallets.length})
              </button>
            </div>
            <button
              onClick={refreshBalances}
              disabled={isLoading || !provider}
              className="flex items-center px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
              刷新余额
            </button>
          </div>
          
          <div className="flex flex-wrap gap-2 mt-2">
            {getWalletGroups().map(group => (
              <button
                key={group}
                onClick={() => selectGroupWallets(group)}
                className={`px-3 py-1 text-sm rounded-full ${
                  wallets.filter(w => (w.group || '默认') === group)
                    .every(w => selectedWallets.includes(w.address))
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                }`}
              >
                {group}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden border border-gray-200 rounded-lg" style={{ maxHeight: '400px', overflowY: 'auto' }}>
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-4 py-2">
                  <input
                    type="checkbox"
                    checked={selectedWallets.length === wallets.length && wallets.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedWallets(wallets.map(w => w.address));
                      } else {
                        setSelectedWallets([]);
                      }
                    }}
                    className="rounded text-blue-600"
                  />
                </th>
                <th scope="col" className="px-4 py-2 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                  钱包地址
                </th>
                <th scope="col" className="px-4 py-2 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                  余额
                </th>
                <th scope="col" className="px-4 py-2 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                  分组
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {wallets.map(wallet => (
                <tr 
                  key={wallet.address}
                  className={`hover:bg-gray-50 ${
                    selectedWallets.includes(wallet.address) ? 'bg-blue-50' : ''
                  }`}
                >
                  <td className="px-4 py-2 whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={selectedWallets.includes(wallet.address)}
                      onChange={() => toggleWallet(wallet.address)}
                      className="rounded text-blue-600"
                    />
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <div className="flex items-center">
                      <span className="text-sm font-mono text-gray-900">
                        {wallet.address.slice(0, 6)}...{wallet.address.slice(-4)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <span className="text-sm text-gray-900">
                      {wallet.displayBalance || new BigNumber(wallet.balance || 0).toFixed(6)}
                    </span>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <span className="text-sm text-gray-700">
                      {wallet.group || '默认'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mb-6">
        <button
          onClick={startBatch}
          disabled={isLoading}
          className={`w-full py-3 rounded-lg font-medium text-white ${
            isLoading
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {isLoading ? (
            <div className="flex items-center justify-center">
              <RefreshCw className="w-5 h-5 mr-2 animate-spin" />
              执行中...
            </div>
          ) : (
            <div className="flex items-center justify-center">
              <ArrowRight className="w-5 h-5 mr-2" />
              开始执行{isPositive(sendValue) ? ` (发送 ${new BigNumber(sendValue).toFixed(6)} ETH)` : ''}
            </div>
          )}
        </button>
      </div>

      {isLoading && progress.total > 0 && (
        <div className="mb-6 space-y-2">
          <div className="flex justify-between text-sm text-gray-700">
            <span>处理进度: {progress.current}/{progress.total}</span>
            <span>失败: {progress.failed}</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div 
              className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${(progress.current / progress.total) * 100}%` }}
            ></div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow">
        <div className="p-4 border-b flex justify-between items-center">
          <h3 className="text-lg font-medium text-gray-900">执行日志</h3>
          <div className="flex space-x-2">
            <button
              onClick={() => clearLogs('all')}
              className="px-2 py-1 text-xs border border-red-300 text-red-600 rounded hover:bg-red-50"
            >
              清除所有日志
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 p-4">
          <div className="space-y-2">
            <div className="flex justify-between items-center mb-2">
              <h4 className="font-medium text-gray-700">发送信息</h4>
              <button
                onClick={() => clearLogs('send')}
                className="px-2 py-0.5 text-xs border border-gray-300 text-gray-600 rounded hover:bg-gray-50"
              >
                清除
              </button>
            </div>
            <div className="max-h-60 overflow-auto space-y-2">
              {sendLogs.map(log => (
                  <div
                    key={log.id}
                    className={`text-sm p-2 rounded ${
                      log.type === 'error' ? 'bg-red-50 text-red-800' :
                      log.type === 'success' ? 'bg-green-50 text-green-800' :
                      log.type === 'pending' ? 'bg-yellow-50 text-yellow-800' :
                      'bg-gray-50 text-gray-900'
                    }`}
                  >
                    <span className="text-gray-600 mr-2">[{log.timestamp}]</span>
                    {log.message}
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
                ))}
              {sendLogs.length === 0 && (
                <div className="text-center text-gray-600">暂无发送信息</div>
              )}
            </div>
          </div>

          {/* Response logs */}
          <div className="space-y-2">
            <div className="flex justify-between items-center mb-2">
              <h4 className="font-medium text-gray-700">返回信息</h4>
              <button
                onClick={() => clearLogs('response')}
                className="px-2 py-0.5 text-xs border border-gray-300 text-gray-600 rounded hover:bg-gray-50"
              >
                清除
              </button>
            </div>
            <div className="max-h-60 overflow-auto space-y-2">
              {responseLogs.map(log => (
                  <div
                    key={log.id}
                    className={`text-sm p-2 rounded ${
                      log.type === 'error' ? 'bg-red-50 text-red-800' :
                      log.type === 'success' ? 'bg-green-50 text-green-800' :
                      log.type === 'pending' ? 'bg-yellow-50 text-yellow-800' :
                      'bg-gray-50 text-gray-900'
                    }`}
                  >
                    <span className="text-gray-600 mr-2">[{log.timestamp}]</span>
                    {log.message}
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
                ))}
              {responseLogs.length === 0 && (
                <div className="text-center text-gray-600">暂无返回信息</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <RpcModal
        isOpen={showRpcModal}
        onClose={() => setShowRpcModal(false)}
        currentRpcUrl={rpcUrl}
        onConnect={handleRpcConnect}
      />
    </div>
  );
}

export default HexCaller;
