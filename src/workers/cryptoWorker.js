import {
  decryptPrivateKeyWithPassphrase,
  encryptPrivateKeyWithPassphrase
} from '../utils/crypto';

self.onmessage = (event) => {
  const { id, type, payload } = event.data || {};
  if (!id || (type !== 'decrypt_batch' && type !== 'encrypt_batch')) {
    return;
  }

  const { items = [], passphrase = '' } = payload || {};
  const results = items.map((item) => {
    try {
      if (type === 'encrypt_batch') {
        return {
          id: item.id,
          ok: true,
          encryptedKey: encryptPrivateKeyWithPassphrase(item.privateKey, passphrase)
        };
      }

      return {
        id: item.id,
        ok: true,
        privateKey: decryptPrivateKeyWithPassphrase(item.encryptedKey, passphrase)
      };
    } catch (err) {
      return {
        id: item.id,
        ok: false,
        error: err?.message || String(err)
      };
    }
  });

  self.postMessage({ id, ok: true, payload: { results } });
};
