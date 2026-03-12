import { useState, useEffect, useCallback, useRef } from 'react';
import { ethers } from 'ethers';
import BigNumber from 'bignumber.js';

/**
 * Gas 查询 Hook
 * @param {Object} provider - ethers provider
 * @param {number} interval - 刷新间隔 (ms)
 * @returns {Object} { gasInfo, isLoading, error, refresh }
 */
const useGas = (provider, interval = 3000) => {
  const [gasInfo, setGasInfo] = useState({
    baseFee: null,
    priorityFee: null,
    totalGas: null,
    baseFeeWei: null,
    priorityFeeWei: null,
    totalGasWei: null,
    isEIP1559: false
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const timerRef = useRef(null);
  const isComponentMounted = useRef(true);

  // 查询 Gas 价格
  const queryGasPrice = useCallback(async () => {
    if (!provider) return;

    setIsLoading(true);
    setError(null);

    try {
      const feeData = await provider.getFeeData();
      
      let baseFee = null;
      let priorityFee = null;
      let totalGas = null;
      let isEIP1559 = false;

      // EIP-1559 链
      if (feeData.maxFeePerGas && feeData.maxPriorityFeePerGas) {
        isEIP1559 = true;
        try {
          const block = await provider.getBlock("latest");
          baseFee = block.baseFeePerGas;
          priorityFee = feeData.maxPriorityFeePerGas;
          
          // 确保 totalGas 大于 priorityFee
          const minTotalGas = priorityFee * BigInt(110) / BigInt(100);
          totalGas = baseFee + priorityFee;
          if (totalGas < minTotalGas) {
            totalGas = minTotalGas;
          }
        } catch (blockError) {
          console.error("获取区块信息失败:", blockError);
          baseFee = feeData.maxFeePerGas;
          priorityFee = feeData.maxPriorityFeePerGas;
          totalGas = feeData.maxFeePerGas;
        }
      }

      // 传统链 (如 BSC)
      if (!baseFee && feeData.gasPrice) {
        baseFee = feeData.gasPrice;
        priorityFee = BigInt(0);
        totalGas = feeData.gasPrice;
      }

      if (isComponentMounted.current) {
        // 使用 BigNumber.js 进行精确转换
        const formatGwei = (wei) => {
          if (!wei) return null;
          return new BigNumber(wei.toString())
            .dividedBy(new BigNumber(10).pow(9))
            .toFixed(6);
        };

        setGasInfo({
          baseFee: formatGwei(baseFee),
          priorityFee: formatGwei(priorityFee),
          totalGas: formatGwei(totalGas),
          baseFeeWei: baseFee ? baseFee.toString() : null,
          priorityFeeWei: priorityFee ? priorityFee.toString() : null,
          totalGasWei: totalGas ? totalGas.toString() : null,
          isEIP1559
        });
      }
    } catch (err) {
      console.error("查询 Gas 价格失败:", err);
      if (isComponentMounted.current) {
        setError(err.message || '查询失败');
        setGasInfo({
          baseFee: null,
          priorityFee: null,
          totalGas: null,
          baseFeeWei: null,
          priorityFeeWei: null,
          totalGasWei: null,
          isEIP1559: false
        });
      }
    } finally {
      if (isComponentMounted.current) {
        setIsLoading(false);
      }
    }
  }, [provider]);

  // 获取用于交易的 Gas 设置
  const getGasSettings = useCallback((customSettings = null) => {
    if (customSettings) {
      // 使用自定义设置
      const { gasLimit, maxFeePerGas, maxPriorityFeePerGas } = customSettings;
      
      if (gasInfo.isEIP1559) {
        return {
          maxFeePerGas: ethers.parseUnits(maxFeePerGas.toString(), 'gwei'),
          maxPriorityFeePerGas: ethers.parseUnits(maxPriorityFeePerGas.toString(), 'gwei'),
          gasLimit: BigInt(gasLimit)
        };
      } else {
        return {
          gasPrice: ethers.parseUnits(maxFeePerGas.toString(), 'gwei'),
          gasLimit: BigInt(gasLimit)
        };
      }
    }

    // 使用自动设置（增加 10% 余量）
    if (gasInfo.isEIP1559 && gasInfo.totalGasWei && gasInfo.priorityFeeWei) {
      const maxFee = BigInt(gasInfo.totalGasWei) * BigInt(110) / BigInt(100);
      const maxPriority = BigInt(gasInfo.priorityFeeWei) * BigInt(110) / BigInt(100);
      
      return {
        maxFeePerGas: maxFee,
        maxPriorityFeePerGas: maxPriority
      };
    } else if (gasInfo.baseFeeWei) {
      const gasPrice = BigInt(gasInfo.baseFeeWei) * BigInt(110) / BigInt(100);
      return { gasPrice };
    }

    return null;
  }, [gasInfo]);

  // 启动/停止定时刷新
  useEffect(() => {
    isComponentMounted.current = true;

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (provider) {
      queryGasPrice();
      timerRef.current = setInterval(queryGasPrice, interval);
    }

    return () => {
      isComponentMounted.current = false;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [provider, interval, queryGasPrice]);

  return {
    gasInfo,
    isLoading,
    error,
    refresh: queryGasPrice,
    getGasSettings
  };
};

export default useGas;
