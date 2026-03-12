let workerInstance = null;
let requestId = 0;
const pending = new Map();

const ensureWorker = () => {
  if (workerInstance) return workerInstance;

  workerInstance = new Worker(new URL('../workers/cryptoWorker.js', import.meta.url), {
    type: 'module'
  });

  workerInstance.onmessage = (event) => {
    const { id, ok, payload, error } = event.data || {};
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);

    if (!ok) {
      entry.reject(new Error(error || 'Worker request failed'));
      return;
    }

    entry.resolve(payload);
  };

  workerInstance.onerror = (err) => {
    pending.forEach(({ reject }) => reject(err instanceof Error ? err : new Error(String(err))));
    pending.clear();
  };

  return workerInstance;
};

export const decryptBatchInWorker = async (items, passphrase) => {
  if (!Array.isArray(items) || items.length === 0) return [];

  const worker = ensureWorker();
  const id = `req_${Date.now()}_${++requestId}`;

  const response = await new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({
      id,
      type: 'decrypt_batch',
      payload: { items, passphrase: passphrase || '' }
    });
  });

  return response?.results || [];
};

export const encryptBatchInWorker = async (items, passphrase) => {
  if (!Array.isArray(items) || items.length === 0) return [];

  const worker = ensureWorker();
  const id = `req_${Date.now()}_${++requestId}`;

  const response = await new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({
      id,
      type: 'encrypt_batch',
      payload: { items, passphrase: passphrase || '' }
    });
  });

  return response?.results || [];
};
