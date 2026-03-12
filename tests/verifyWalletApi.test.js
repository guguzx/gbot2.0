import test from 'node:test';
import assert from 'node:assert/strict';
import { ethers } from 'ethers';

import verifyWalletHandler from '../api/verify-wallet.js';
import { issueChallenge } from '../api/_lib/challenge.js';

const createMockRes = () => {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    ended: false,
    setHeader(key, value) {
      this.headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      this.ended = true;
      return this;
    }
  };
};

test('verify-wallet accepts valid challenge signature once', async () => {
  const wallet = ethers.Wallet.createRandom();
  process.env.WHITELIST_WALLETS = wallet.address;

  const challenge = issueChallenge({
    address: wallet.address,
    action: 'verify-wallet:login',
    payload: {}
  });
  const signature = await wallet.signMessage(challenge.message);

  const req = {
    method: 'POST',
    headers: {
      origin: 'http://localhost:5173'
    },
    body: {
      address: wallet.address,
      signature,
      challengeId: challenge.challengeId
    }
  };
  const res = createMockRes();

  await verifyWalletHandler(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.address.toLowerCase(), wallet.address.toLowerCase());
  assert.equal(res.body.whitelistBypassed, true);

  const replayRes = createMockRes();
  await verifyWalletHandler(req, replayRes);
  assert.equal(replayRes.statusCode, 401);
});

test('verify-wallet accepts non-whitelisted wallet when whitelist is bypassed', async () => {
  const wallet = ethers.Wallet.createRandom();
  process.env.WHITELIST_WALLETS = ethers.Wallet.createRandom().address;

  const challenge = issueChallenge({
    address: wallet.address,
    action: 'verify-wallet:login',
    payload: {}
  });
  const signature = await wallet.signMessage(challenge.message);

  const req = {
    method: 'POST',
    headers: {
      origin: 'http://localhost:5173'
    },
    body: {
      address: wallet.address,
      signature,
      challengeId: challenge.challengeId
    }
  };
  const res = createMockRes();

  await verifyWalletHandler(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.whitelistBypassed, true);
});
