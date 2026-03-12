import test from 'node:test';
import assert from 'node:assert/strict';
import { ethers } from 'ethers';

import { issueChallenge, verifyChallengeSignature } from '../api/_lib/challenge.js';

test('challenge can be verified exactly once', async () => {
  const wallet = ethers.Wallet.createRandom();
  const action = 'verify-wallet:login';
  const payload = {};

  const challenge = issueChallenge({
    address: wallet.address,
    action,
    payload
  });

  const signature = await wallet.signMessage(challenge.message);

  assert.equal(
    await verifyChallengeSignature({
      address: wallet.address,
      action,
      signature,
      challengeId: challenge.challengeId,
      payload
    }),
    true
  );

  await assert.rejects(async () => {
    await verifyChallengeSignature({
      address: wallet.address,
      action,
      signature,
      challengeId: challenge.challengeId,
      payload
    });
  });
});

test('challenge verification rejects payload tampering', async () => {
  const wallet = ethers.Wallet.createRandom();

  const challenge = issueChallenge({
    address: wallet.address,
    action: 'admin:add-wallet',
    payload: { walletToAdd: '0xabc' }
  });

  const signature = await wallet.signMessage(challenge.message);

  await assert.rejects(async () => {
    await verifyChallengeSignature({
      address: wallet.address,
      action: 'admin:add-wallet',
      signature,
      challengeId: challenge.challengeId,
      payload: { walletToAdd: '0xdef' }
    });
  }, /Payload mismatch/);
});
