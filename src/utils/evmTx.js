import { ethers } from 'ethers';

const BPS_DENOM = 10000n;

const bumpByBps = (value, bps) => {
  if (value == null) return undefined;
  const normalized = BigInt(value);
  return (normalized * (BPS_DENOM + BigInt(bps))) / BPS_DENOM;
};

export const isEip1559FeeData = (feeData) => {
  return feeData?.maxFeePerGas != null && feeData?.maxPriorityFeePerGas != null;
};

export const buildGasOverrides = ({
  feeData,
  autoGas,
  baseGas,
  priorityGas,
  gasLimit,
  defaultGasLimit = 21000n,
  autoBumpBps = 500
}) => {
  const overrides = {
    gasLimit: gasLimit != null ? BigInt(gasLimit) : BigInt(defaultGasLimit)
  };

  if (autoGas) {
    if (isEip1559FeeData(feeData)) {
      overrides.maxFeePerGas = bumpByBps(feeData.maxFeePerGas, autoBumpBps);
      overrides.maxPriorityFeePerGas = bumpByBps(feeData.maxPriorityFeePerGas, autoBumpBps);
      return overrides;
    }

    if (feeData?.gasPrice != null) {
      overrides.gasPrice = bumpByBps(feeData.gasPrice, autoBumpBps);
      return overrides;
    }

    throw new Error('Unable to determine gas price from RPC fee data');
  }

  const parsedBaseGas = ethers.parseUnits(baseGas || '0', 'gwei');
  if (isEip1559FeeData(feeData)) {
    const parsedPriorityGas = ethers.parseUnits(priorityGas || '0', 'gwei');
    overrides.maxPriorityFeePerGas = parsedPriorityGas;
    overrides.maxFeePerGas = parsedBaseGas + parsedPriorityGas;
    return overrides;
  }

  overrides.gasPrice = parsedBaseGas;
  return overrides;
};

export const estimateGasCost = ({ gasLimit, overrides, feeData }) => {
  const effectiveGasLimit = gasLimit != null ? BigInt(gasLimit) : BigInt(overrides?.gasLimit || 21000n);

  if (overrides?.maxFeePerGas != null) {
    return BigInt(overrides.maxFeePerGas) * effectiveGasLimit;
  }

  if (overrides?.gasPrice != null) {
    return BigInt(overrides.gasPrice) * effectiveGasLimit;
  }

  if (isEip1559FeeData(feeData)) {
    return BigInt(feeData.maxFeePerGas) * effectiveGasLimit;
  }

  if (feeData?.gasPrice != null) {
    return BigInt(feeData.gasPrice) * effectiveGasLimit;
  }

  throw new Error('Unable to estimate gas cost');
};

export const isNonceError = (message = '') => {
  const normalized = message.toLowerCase();
  return normalized.includes('nonce too low')
    || normalized.includes('nonce has already been used');
};

// "already known" / "replacement underpriced" may indicate tx is already in mempool.
// Retrying with a new nonce can create duplicate transfers, so treat them separately.
export const isAmbiguousBroadcastError = (message = '') => {
  const normalized = message.toLowerCase();
  return normalized.includes('already known')
    || normalized.includes('replacement transaction underpriced')
    || normalized.includes('transaction already exists');
};
