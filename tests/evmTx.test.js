import test from 'node:test';
import assert from 'node:assert/strict';
import { ethers } from 'ethers';

import {
  buildGasOverrides,
  estimateGasCost,
  isNonceError,
  isAmbiguousBroadcastError
} from '../src/utils/evmTx.js';

test('buildGasOverrides uses EIP-1559 fields when available', () => {
  const feeData = {
    maxFeePerGas: ethers.parseUnits('20', 'gwei'),
    maxPriorityFeePerGas: ethers.parseUnits('1', 'gwei'),
    gasPrice: ethers.parseUnits('15', 'gwei')
  };

  const overrides = buildGasOverrides({
    feeData,
    autoGas: true,
    gasLimit: 21000n
  });

  assert.ok(overrides.maxFeePerGas > feeData.maxFeePerGas);
  assert.ok(overrides.maxPriorityFeePerGas > feeData.maxPriorityFeePerGas);
  assert.equal(overrides.gasPrice, undefined);
});

test('buildGasOverrides falls back to legacy gasPrice', () => {
  const feeData = {
    gasPrice: ethers.parseUnits('6', 'gwei')
  };

  const overrides = buildGasOverrides({
    feeData,
    autoGas: true,
    gasLimit: 50000n
  });

  assert.ok(overrides.gasPrice > feeData.gasPrice);
  assert.equal(overrides.maxFeePerGas, undefined);
  assert.equal(overrides.maxPriorityFeePerGas, undefined);
});

test('manual gas on legacy chain uses base gas as gasPrice', () => {
  const feeData = {
    gasPrice: ethers.parseUnits('5', 'gwei')
  };

  const overrides = buildGasOverrides({
    feeData,
    autoGas: false,
    baseGas: '7',
    priorityGas: '2',
    gasLimit: 42000n
  });

  assert.equal(overrides.gasPrice, ethers.parseUnits('7', 'gwei'));
});

test('estimateGasCost uses explicit overrides', () => {
  const feeData = {
    gasPrice: ethers.parseUnits('3', 'gwei')
  };
  const overrides = {
    gasLimit: 21000n,
    gasPrice: ethers.parseUnits('10', 'gwei')
  };

  const total = estimateGasCost({
    gasLimit: overrides.gasLimit,
    overrides,
    feeData
  });

  assert.equal(total, 21000n * ethers.parseUnits('10', 'gwei'));
});

test('isNonceError detects nonce-related RPC failures', () => {
  assert.equal(isNonceError('nonce too low'), true);
  assert.equal(isNonceError('nonce has already been used'), true);
  assert.equal(isNonceError('replacement transaction underpriced'), false);
  assert.equal(isNonceError('already known'), false);
  assert.equal(isNonceError('insufficient funds'), false);
});

test('isAmbiguousBroadcastError detects mempool-ambiguous failures', () => {
  assert.equal(isAmbiguousBroadcastError('already known'), true);
  assert.equal(isAmbiguousBroadcastError('replacement transaction underpriced'), true);
  assert.equal(isAmbiguousBroadcastError('transaction already exists'), true);
  assert.equal(isAmbiguousBroadcastError('nonce too low'), false);
});
