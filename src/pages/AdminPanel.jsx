import React, { useState } from 'react';
import { Shield, Plus, Trash2, RefreshCw, List } from 'lucide-react';
import { ethers } from 'ethers';
import { readJsonResponse } from '../utils/http';
import { buildApiUrl } from '../utils/api';

const AdminPanel = () => {
  const [walletToAdd, setWalletToAdd] = useState('');
  const [walletToRemove, setWalletToRemove] = useState('');
  const [whitelist, setWhitelist] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const getProvider = () => {
    if (window.okxwallet) return window.okxwallet;
    if (window.ethereum) return window.ethereum;
    return null;
  };

  const requestChallenge = async (address, action, payload = {}) => {
    const response = await fetch(buildApiUrl('/api/auth/challenge'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, action, payload })
    });

    return await readJsonResponse(response, 'Failed to create challenge');
  };

  const signAdminAction = async (action, payload = {}) => {
    const provider = getProvider();
    if (!provider) {
      throw new Error('Please install wallet extension (OKX Wallet or MetaMask)');
    }

    const accounts = await provider.request({ method: 'eth_requestAccounts' });
    const adminAddress = accounts[0];
    if (!ethers.isAddress(adminAddress)) {
      throw new Error('Invalid connected wallet address');
    }

    const challenge = await requestChallenge(adminAddress, action, payload);
    const signature = await provider.request({
      method: 'personal_sign',
      params: [challenge.message, adminAddress],
    });

    return {
      adminAddress,
      signature,
      challengeId: challenge.challengeId
    };
  };

  const handleListWallets = async () => {
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const auth = await signAdminAction('admin:list-wallets');

      const response = await fetch(buildApiUrl('/api/admin/list-wallets'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(auth)
      });

      const result = await readJsonResponse(response, 'Failed to load whitelist');

      setWhitelist(result.whitelist || []);
      setMessage({ type: 'success', text: `Loaded ${result.count ?? 0} wallet(s)` });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleAddWallet = async () => {
    if (!walletToAdd) {
      setMessage({ type: 'error', text: 'Please enter wallet address' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const normalizedWallet = walletToAdd.trim().toLowerCase();
      const auth = await signAdminAction('admin:add-wallet', {
        walletToAdd: normalizedWallet
      });

      const response = await fetch(buildApiUrl('/api/admin/add-wallet'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...auth, walletToAdd: normalizedWallet })
      });

      const result = await readJsonResponse(response, 'Failed to add wallet');

      setWhitelist(result.whitelist || []);
      setWalletToAdd('');
      setMessage({ type: 'success', text: `${result.message}. ${result.note || ''}` });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveWallet = async (wallet) => {
    const targetWallet = (wallet || walletToRemove || '').trim().toLowerCase();
    if (!targetWallet) {
      setMessage({ type: 'error', text: 'Please enter wallet address' });
      return;
    }

    if (!window.confirm(`Confirm removing ${targetWallet}?`)) {
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const auth = await signAdminAction('admin:remove-wallet', {
        walletToRemove: targetWallet
      });

      const response = await fetch(buildApiUrl('/api/admin/remove-wallet'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...auth, walletToRemove: targetWallet })
      });

      const result = await readJsonResponse(response, 'Failed to remove wallet');

      setWhitelist(result.whitelist || []);
      setWalletToRemove('');
      setMessage({ type: 'success', text: `${result.message}. ${result.note || ''}` });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleRedeploy = async () => {
    setMessage({
      type: 'info',
      text: 'Redeploy is triggered automatically by add/remove APIs when possible.'
    });
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex items-center gap-3 mb-6">
          <Shield className="w-8 h-8 text-blue-600" />
          <h1 className="text-2xl font-bold text-gray-900">Whitelist Admin</h1>
        </div>

        <p className="text-gray-600 mb-6">
          Every operation requires a fresh one-time challenge signature. This prevents signature replay.
        </p>

        {message.text && (
          <div
            className={`mb-6 p-4 rounded-lg ${
              message.type === 'success'
                ? 'bg-green-50 text-green-700'
                : message.type === 'error'
                  ? 'bg-red-50 text-red-700'
                  : 'bg-blue-50 text-blue-700'
            }`}
          >
            {message.text}
          </div>
        )}

        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Plus className="w-5 h-5" /> Add Wallet
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={walletToAdd}
              onChange={(e) => setWalletToAdd(e.target.value)}
              placeholder="Wallet address (0x...)"
              className="flex-1 p-3 border rounded-lg text-black"
            />
            <button
              onClick={handleAddWallet}
              disabled={loading}
              className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              {loading ? 'Processing...' : 'Add'}
            </button>
          </div>
        </div>

        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <List className="w-5 h-5" /> Current Whitelist
          </h2>
          <button
            onClick={handleListWallets}
            disabled={loading}
            className="mb-4 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {whitelist.length > 0 ? (
            <ul className="space-y-2">
              {whitelist.map((wallet, index) => (
                <li key={index} className="flex items-center justify-between p-3 bg-white rounded border">
                  <span className="font-mono text-sm text-gray-900">{wallet}</span>
                  <button
                    onClick={() => handleRemoveWallet(wallet)}
                    disabled={loading}
                    className="p-2 text-red-600 hover:bg-red-50 rounded"
                    title="Remove"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-gray-500">Click refresh to load whitelist.</p>
          )}
        </div>

        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Trash2 className="w-5 h-5" /> Remove Wallet
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={walletToRemove}
              onChange={(e) => setWalletToRemove(e.target.value)}
              placeholder="Wallet address (0x...)"
              className="flex-1 p-3 border rounded-lg text-black"
            />
            <button
              onClick={() => handleRemoveWallet()}
              disabled={loading}
              className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
            >
              {loading ? 'Processing...' : 'Remove'}
            </button>
          </div>
        </div>

        <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
          <h3 className="font-semibold text-blue-800 mb-2">Notes</h3>
          <p className="text-blue-700 text-sm">
            Whitelist changes update environment variables and attempt production redeploy automatically.
          </p>
          <button onClick={handleRedeploy} className="text-blue-700 text-sm underline mt-2">
            Show redeploy info
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminPanel;

