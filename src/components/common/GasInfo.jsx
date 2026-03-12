import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ethers } from 'ethers';
import { RefreshCw } from 'lucide-react';
import { safeFormat, BigNumber } from '../../utils/precision';

/**
 * Gas 信息显示组件
 * @param {Object} provider - ethers provider
 * @param {number} refreshInterval - 刷新间隔 (ms)
 * @param {boolean} showRefreshButton - 是否显示刷新按钮
 * @param {boolean} compact - 紧凑模式
 */
const GasInfo = ({
  provider,
  refreshInterval = 3000,
  showRefreshButton = false,
  compact = false
}) => {
  const [gasInfo, setGasInfo] = useState({
    baseFee: null,
    priorityFee: null,
    totalGas: null,
    isLoading: false
  });

  const timerRef = useRef(null);
  const isComponentMounted = useRef(true);

  // 查询 Gas 价格
  const queryGasPrice = useCallback(async () => {
    if (!provider) return;

    setGasInfo(prev => ({ ...prev, isLoading: true }));

    try {
      const feeData = await provider.getFeeData();
      
      let baseFee = null;
      let priorityFee = null;
      let totalGas = null;

      // EIP-1559 链
      if (feeData.maxFeePerGas && feeData.maxPriorityFeePerGas) {
        try {
          const block = await provider.getBlock("latest");
          baseFee = block.baseFeePerGas;
          priorityFee = feeData.maxPriorityFeePerGas;
          totalGas = baseFee + priorityFee;
        } catch (blockError) {
          console.error("获取区块信息失败:", blockError);
        }
      }

      // 传统链 (如 BSC)
      if (!baseFee && feeData.gasPrice) {
        baseFee = feeData.gasPrice;
        priorityFee = BigInt(0);
        totalGas = feeData.gasPrice;
      }

      if (isComponentMounted.current) {
        setGasInfo({
          baseFee: baseFee ? ethers.formatUnits(baseFee, "gwei") : "N/A",
          priorityFee: priorityFee ? ethers.formatUnits(priorityFee, "gwei") : "N/A",
          totalGas: totalGas ? ethers.formatUnits(totalGas, "gwei") : "N/A",
          isLoading: false
        });
      }
    } catch (error) {
      console.error("查询 Gas 价格失败:", error);
      if (isComponentMounted.current) {
        setGasInfo({
          baseFee: "Error",
          priorityFee: "Error",
          totalGas: "Error",
          isLoading: false
        });
      }
    }
  }, [provider]);

  // 启动/停止定时刷新
  useEffect(() => {
    isComponentMounted.current = true;

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (provider) {
      queryGasPrice();
      timerRef.current = setInterval(queryGasPrice, refreshInterval);
    }

    return () => {
      isComponentMounted.current = false;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [provider, refreshInterval, queryGasPrice]);

  // 格式化显示（使用精度安全的方法）
  const formatGwei = (value) => {
    if (!value || value === 'N/A' || value === 'Error') return value;
    try {
      return safeFormat(value, 2);
    } catch (e) {
      return value;
    }
  };

  if (!provider) {
    return (
      <div className="text-sm text-gray-500">
        未连接 RPC
      </div>
    );
  }

  // 紧凑模式
  if (compact) {
    return (
      <div className="flex items-center space-x-2 text-sm">
        <span className="text-gray-600">Gas:</span>
        <span className="font-medium text-black">
          {formatGwei(gasInfo.totalGas)} gwei
        </span>
        {gasInfo.isLoading && (
          <RefreshCw className="w-3 h-3 text-blue-500 animate-spin" />
        )}
      </div>
    );
  }

  // 完整模式
  return (
    <div className="p-3 bg-gray-50 rounded-md">
      <div className="flex justify-between items-center mb-2">
        <h4 className="text-sm font-medium text-black">
          实时 Gas (每{refreshInterval / 1000}秒更新)
        </h4>
        <div className="flex items-center space-x-2">
          {gasInfo.isLoading && (
            <RefreshCw className="w-4 h-4 text-blue-600 animate-spin" />
          )}
          {showRefreshButton && (
            <button
              onClick={queryGasPrice}
              disabled={gasInfo.isLoading}
              className="p-1 text-gray-500 hover:text-gray-700 rounded"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
      
      <div className="grid grid-cols-3 gap-2 text-sm">
        <div className="bg-blue-50 p-2 rounded">
          <p className="text-xs text-gray-600">Base Fee</p>
          <p className="font-bold text-black">
            {formatGwei(gasInfo.baseFee)} <span className="text-xs font-normal">gwei</span>
          </p>
        </div>
        <div className="bg-purple-50 p-2 rounded">
          <p className="text-xs text-gray-600">Priority</p>
          <p className="font-bold text-black">
            {formatGwei(gasInfo.priorityFee)} <span className="text-xs font-normal">gwei</span>
          </p>
        </div>
        <div className="bg-green-50 p-2 rounded">
          <p className="text-xs text-gray-600">Total</p>
          <p className="font-bold text-black">
            {formatGwei(gasInfo.totalGas)} <span className="text-xs font-normal">gwei</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default GasInfo;
