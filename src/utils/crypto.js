import CryptoJS from 'crypto-js';

const PASSPHRASE_SESSION_KEY = 'wallet_encryption_passphrase';
const ENCRYPTION_PREFIX = 'enc:v2:';
const PBKDF2_ITERATIONS = 250000;
const DISABLE_WALLET_ENCRYPTION = true;

const LEGACY_KEY = import.meta.env.VITE_LEGACY_WALLET_KEY;
const LEGACY_SALT = import.meta.env.VITE_LEGACY_WALLET_SALT;
const LEGACY_NEW_ITERATIONS = 10000;
const LEGACY_OLD_ITERATIONS = 1000;

let inMemoryPassphrase = '';

const isBrowser = () => typeof window !== 'undefined';

const readSessionPassphrase = () => {
  if (!isBrowser()) return '';
  return window.sessionStorage.getItem(PASSPHRASE_SESSION_KEY) || '';
};

const writeSessionPassphrase = (passphrase) => {
  if (!isBrowser()) return;
  if (!passphrase) {
    window.sessionStorage.removeItem(PASSPHRASE_SESSION_KEY);
    return;
  }
  window.sessionStorage.setItem(PASSPHRASE_SESSION_KEY, passphrase);
};

const requirePassphrase = () => {
  if (inMemoryPassphrase) return inMemoryPassphrase;

  const stored = readSessionPassphrase();
  if (stored) {
    inMemoryPassphrase = stored;
    return stored;
  }

  throw new Error('Wallet encryption passphrase is required');
};

const deriveKey = (passphrase, saltHex) => {
  return CryptoJS.PBKDF2(passphrase, CryptoJS.enc.Hex.parse(saltHex), {
    keySize: 256 / 32,
    iterations: PBKDF2_ITERATIONS,
    hasher: CryptoJS.algo.SHA256
  });
};

const encodeBase64 = (value) => {
  if (typeof btoa === 'function') {
    return btoa(value);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(value, 'utf8').toString('base64');
  }
  throw new Error('Base64 encoder is not available in current runtime');
};

const decodeBase64 = (value) => {
  if (typeof atob === 'function') {
    return atob(value);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(value, 'base64').toString('utf8');
  }
  throw new Error('Base64 decoder is not available in current runtime');
};

const tryLegacyDecrypt = (encryptedKey) => {
  if (!LEGACY_KEY || !LEGACY_SALT) return null;

  const decryptWithIterations = (iterations) => {
    const key = CryptoJS.PBKDF2(LEGACY_KEY, LEGACY_SALT, {
      keySize: 256 / 32,
      iterations
    });
    const decrypted = CryptoJS.AES.decrypt(encryptedKey, key.toString());
    const result = decrypted.toString(CryptoJS.enc.Utf8);
    return result || null;
  };

  return decryptWithIterations(LEGACY_NEW_ITERATIONS) || decryptWithIterations(LEGACY_OLD_ITERATIONS);
};

export const setEncryptionPassphrase = (passphrase, persistToSession = true) => {
  const normalized = (passphrase || '').trim();
  if (!normalized) {
    throw new Error('Passphrase cannot be empty');
  }

  inMemoryPassphrase = normalized;
  if (persistToSession) {
    writeSessionPassphrase(normalized);
  }
};

export const clearEncryptionPassphrase = () => {
  inMemoryPassphrase = '';
  writeSessionPassphrase('');
};

export const hasEncryptionPassphrase = () => {
  return Boolean(inMemoryPassphrase || readSessionPassphrase());
};

export const getEncryptionPassphrase = () => {
  return inMemoryPassphrase || readSessionPassphrase() || '';
};

export const encryptPrivateKey = (privateKey) => {
  if (DISABLE_WALLET_ENCRYPTION) {
    if (!privateKey) {
      throw new Error('Private key is required');
    }
    return privateKey;
  }
  const passphrase = requirePassphrase();
  return encryptPrivateKeyWithPassphrase(privateKey, passphrase);
};

export const encryptPrivateKeyWithPassphrase = (privateKey, passphrase) => {
  if (DISABLE_WALLET_ENCRYPTION) {
    if (!privateKey) {
      throw new Error('Private key is required');
    }
    return privateKey;
  }
  if (!privateKey) {
    throw new Error('Private key is required');
  }

  const normalizedPassphrase = String(passphrase || '').trim();
  if (!normalizedPassphrase) {
    throw new Error('Wallet encryption passphrase is required');
  }

  const salt = CryptoJS.lib.WordArray.random(16).toString(CryptoJS.enc.Hex);
  const iv = CryptoJS.lib.WordArray.random(16).toString(CryptoJS.enc.Hex);
  const key = deriveKey(normalizedPassphrase, salt);

  const encrypted = CryptoJS.AES.encrypt(privateKey, key, {
    iv: CryptoJS.enc.Hex.parse(iv),
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7
  }).ciphertext.toString(CryptoJS.enc.Base64);

  const payload = {
    v: 2,
    i: PBKDF2_ITERATIONS,
    s: salt,
    iv,
    c: encrypted
  };

  return `${ENCRYPTION_PREFIX}${encodeBase64(JSON.stringify(payload))}`;
};

export const decryptPrivateKey = (encryptedKey) => {
  if (!encryptedKey) {
    throw new Error('Encrypted key is required');
  }

  if (/^0x[0-9a-fA-F]{64}$/.test(encryptedKey)) {
    return encryptedKey;
  }

  if (!encryptedKey.startsWith(ENCRYPTION_PREFIX)) {
    const legacy = tryLegacyDecrypt(encryptedKey);
    if (legacy) return legacy;
    throw new Error('Unsupported key format. Please re-import wallet with new encryption format.');
  }

  const encodedPayload = encryptedKey.slice(ENCRYPTION_PREFIX.length);
  let payload;
  try {
    payload = JSON.parse(decodeBase64(encodedPayload));
  } catch {
    throw new Error('Invalid encrypted key payload');
  }

  if (!payload?.s || !payload?.iv || !payload?.c) {
    throw new Error('Invalid encrypted key payload');
  }

  const passphrase = requirePassphrase();
  const key = deriveKey(passphrase, payload.s);

  const decrypted = CryptoJS.AES.decrypt(
    { ciphertext: CryptoJS.enc.Base64.parse(payload.c) },
    key,
    {
      iv: CryptoJS.enc.Hex.parse(payload.iv),
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7
    }
  );

  const result = decrypted.toString(CryptoJS.enc.Utf8);
  if (!result) {
    throw new Error('Failed to decrypt private key. Check passphrase.');
  }

  return result;
};

export const decryptPrivateKeyWithPassphrase = (encryptedKey, passphrase) => {
  if (!encryptedKey) {
    throw new Error('Encrypted key is required');
  }

  if (/^0x[0-9a-fA-F]{64}$/.test(encryptedKey)) {
    return encryptedKey;
  }

  if (!encryptedKey.startsWith(ENCRYPTION_PREFIX)) {
    const legacy = tryLegacyDecrypt(encryptedKey);
    if (legacy) return legacy;
    throw new Error('Unsupported key format. Please re-import wallet with new encryption format.');
  }

  const normalizedPassphrase = String(passphrase || '').trim();
  if (!normalizedPassphrase) {
    throw new Error('Wallet encryption passphrase is required');
  }

  const encodedPayload = encryptedKey.slice(ENCRYPTION_PREFIX.length);
  let payload;
  try {
    payload = JSON.parse(decodeBase64(encodedPayload));
  } catch {
    throw new Error('Invalid encrypted key payload');
  }

  if (!payload?.s || !payload?.iv || !payload?.c) {
    throw new Error('Invalid encrypted key payload');
  }

  const key = deriveKey(normalizedPassphrase, payload.s);
  const decrypted = CryptoJS.AES.decrypt(
    { ciphertext: CryptoJS.enc.Base64.parse(payload.c) },
    key,
    {
      iv: CryptoJS.enc.Hex.parse(payload.iv),
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7
    }
  );

  const result = decrypted.toString(CryptoJS.enc.Utf8);
  if (!result) {
    throw new Error('Failed to decrypt private key. Check passphrase.');
  }

  return result;
};

export const isEncrypted = (key) => {
  if (!key) return false;
  return key.startsWith(ENCRYPTION_PREFIX) || !/^0x[0-9a-fA-F]{64}$/.test(key);
};
