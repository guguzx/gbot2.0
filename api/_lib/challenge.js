import crypto from 'node:crypto';
import { ethers } from 'ethers';

const CHALLENGE_TTL_MS = Number(process.env.AUTH_CHALLENGE_TTL_MS || 5 * 60 * 1000);
const MAX_USED_CHALLENGES = Number(process.env.AUTH_MAX_USED_CHALLENGES || 20000);
const KV_REST_API_URL = process.env.KV_REST_API_URL || '';
const KV_REST_API_TOKEN = process.env.KV_REST_API_TOKEN || '';
const HAS_DURABLE_REPLAY_STORE = Boolean(KV_REST_API_URL && KV_REST_API_TOKEN);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const getChallengeSecret = () => {
  if (process.env.AUTH_CHALLENGE_SECRET) {
    return process.env.AUTH_CHALLENGE_SECRET;
  }

  if (IS_PRODUCTION) {
    throw new Error('AUTH_CHALLENGE_SECRET is required in production');
  }

  if (!globalThis.__GBOT_AUTH_CHALLENGE_SECRET__) {
    globalThis.__GBOT_AUTH_CHALLENGE_SECRET__ = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__GBOT_AUTH_CHALLENGE_SECRET__;
};

const assertReplayStoreReady = () => {
  if (IS_PRODUCTION && !HAS_DURABLE_REPLAY_STORE) {
    throw new Error('KV_REST_API_URL and KV_REST_API_TOKEN are required in production for replay protection');
  }
};

const stableStringify = (value) => {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
};

const payloadHash = (payload) => ethers.id(stableStringify(payload || {}));

const getUsedStore = () => {
  if (!globalThis.__GBOT_USED_CHALLENGES__) {
    globalThis.__GBOT_USED_CHALLENGES__ = new Map();
  }
  return globalThis.__GBOT_USED_CHALLENGES__;
};

const cleanupUsedStore = () => {
  if (HAS_DURABLE_REPLAY_STORE) return;

  const now = Date.now();
  const store = getUsedStore();
  for (const [challengeId, expiresAt] of store.entries()) {
    if (expiresAt <= now) {
      store.delete(challengeId);
    }
  }

  if (store.size <= MAX_USED_CHALLENGES) return;
  const sorted = [...store.entries()].sort((a, b) => a[1] - b[1]);
  const overflow = sorted.slice(0, store.size - MAX_USED_CHALLENGES);
  overflow.forEach(([challengeId]) => store.delete(challengeId));
};

const markChallengeAsUsedDurable = async (challengeId, expiresAt) => {
  const ttlSeconds = Math.max(1, Math.ceil((expiresAt - Date.now()) / 1000));
  const key = `gbot:challenge:used:${challengeId}`;
  const requestUrl = `${KV_REST_API_URL.replace(/\/$/, '')}/set/${encodeURIComponent(key)}/1?EX=${ttlSeconds}&NX=true`;

  const response = await fetch(requestUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_REST_API_TOKEN}`
    }
  });

  if (!response.ok) {
    throw new Error(`Replay store request failed (${response.status})`);
  }

  const payload = await response.json();
  const result = payload?.result;
  if (result === 'OK' || result === true || result === 1) {
    return true;
  }
  if (result === null || result === false || result === 0) {
    return false;
  }

  throw new Error('Unexpected replay store response');
};

const markChallengeAsUsedMemory = (challengeId, expiresAt) => {
  const usedStore = getUsedStore();
  if (usedStore.has(challengeId)) {
    return false;
  }
  usedStore.set(challengeId, expiresAt);
  cleanupUsedStore();
  return true;
};

const markChallengeAsUsed = async (challengeId, expiresAt) => {
  if (HAS_DURABLE_REPLAY_STORE) {
    return markChallengeAsUsedDurable(challengeId, expiresAt);
  }
  return markChallengeAsUsedMemory(challengeId, expiresAt);
};

const signToken = (payloadB64) => {
  const challengeSecret = getChallengeSecret();
  return crypto
    .createHmac('sha256', challengeSecret)
    .update(payloadB64)
    .digest('base64url');
};

const encodeChallengeId = (payload) => {
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = signToken(payloadB64);
  return `${payloadB64}.${signature}`;
};

const decodeAndVerifyChallengeId = (challengeId) => {
  const [payloadB64, signature] = String(challengeId || '').split('.');
  if (!payloadB64 || !signature) {
    throw new Error('Invalid challengeId');
  }

  const expected = signToken(payloadB64);
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) {
    throw new Error('Invalid challenge signature');
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid challenge payload');
  }
  return payload;
};

const buildMessage = ({ address, action, nonce, issuedAt, expiresAt, payloadDigest }) => {
  return [
    'GBOT Auth Challenge',
    '',
    `Address: ${address}`,
    `Action: ${action}`,
    `Nonce: ${nonce}`,
    `IssuedAt: ${issuedAt}`,
    `ExpiresAt: ${expiresAt}`,
    `PayloadHash: ${payloadDigest}`
  ].join('\n');
};

export const issueChallenge = ({ address, action, payload = {} }) => {
  assertReplayStoreReady();

  if (!address || !ethers.isAddress(address)) {
    throw new Error('Invalid wallet address');
  }

  if (!action || typeof action !== 'string') {
    throw new Error('Invalid action');
  }

  const normalizedAddress = address.toLowerCase();
  const issuedAt = Date.now();
  const expiresAt = issuedAt + CHALLENGE_TTL_MS;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payloadDigest = payloadHash(payload);
  const challengePayload = {
    address: normalizedAddress,
    action,
    issuedAt,
    expiresAt,
    nonce,
    payloadDigest
  };
  const challengeId = encodeChallengeId(challengePayload);
  const message = buildMessage(challengePayload);

  cleanupUsedStore();

  return {
    challengeId,
    message,
    expiresAt,
    ttlMs: CHALLENGE_TTL_MS
  };
};

export const verifyChallengeSignature = async ({
  address,
  action,
  signature,
  challengeId,
  payload = {}
}) => {
  if (!address || !ethers.isAddress(address)) {
    throw new Error('Invalid wallet address');
  }

  if (!signature || typeof signature !== 'string') {
    throw new Error('Missing signature');
  }

  if (!challengeId || typeof challengeId !== 'string') {
    throw new Error('Missing challengeId');
  }

  const challenge = decodeAndVerifyChallengeId(challengeId);
  const now = Date.now();
  if (challenge.expiresAt <= now) {
    throw new Error('Challenge expired');
  }

  const normalizedAddress = address.toLowerCase();
  if (challenge.address !== normalizedAddress) {
    throw new Error('Address mismatch');
  }

  if (challenge.action !== action) {
    throw new Error('Action mismatch');
  }

  const expectedPayloadDigest = payloadHash(payload);
  if (challenge.payloadDigest !== expectedPayloadDigest) {
    throw new Error('Payload mismatch');
  }

  const recoveredAddress = ethers.verifyMessage(buildMessage(challenge), signature).toLowerCase();
  if (recoveredAddress !== normalizedAddress) {
    throw new Error('Signature verification failed');
  }

  const marked = await markChallengeAsUsed(challengeId, challenge.expiresAt);
  if (!marked) {
    throw new Error('Challenge not found or already used');
  }

  return true;
};
