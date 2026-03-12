import { ethers } from 'ethers';
import { applyCors } from '../_lib/cors.js';
import { verifyChallengeSignature } from '../_lib/challenge.js';
import { getWhitelist } from '../_lib/whitelist.js';

const ADMIN_WALLET = (process.env.ADMIN_WALLET || '').toLowerCase();
const VERCEL_TOKEN = process.env.VERCEL_TOKEN;
const VERCEL_PROJECT_ID = process.env.VERCEL_PROJECT_ID;

const ensureAdminEnv = () => {
  if (!ADMIN_WALLET) throw new Error('ADMIN_WALLET is not configured');
  if (!VERCEL_TOKEN) throw new Error('VERCEL_TOKEN is not configured');
  if (!VERCEL_PROJECT_ID) throw new Error('VERCEL_PROJECT_ID is not configured');
};

const parseJsonSafe = async (response) => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

const assertOk = async (response, context) => {
  if (response.ok) return;
  const body = await parseJsonSafe(response);
  const detail = body?.error?.message || body?.error || body?.message || response.statusText;
  throw new Error(`${context} failed (${response.status}): ${detail}`);
};

async function updateEnvVariable(wallets) {
  const value = wallets.join(',');

  const listRes = await fetch(`https://api.vercel.com/v10/projects/${VERCEL_PROJECT_ID}/env`, {
    headers: { Authorization: `Bearer ${VERCEL_TOKEN}` }
  });
  await assertOk(listRes, 'List Vercel env vars');

  const envs = await listRes.json();
  const existingEnv = envs.envs?.find((envVar) => envVar.key === 'WHITELIST_WALLETS');

  if (existingEnv) {
    const updateRes = await fetch(`https://api.vercel.com/v10/projects/${VERCEL_PROJECT_ID}/env/${existingEnv.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${VERCEL_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ value })
    });
    await assertOk(updateRes, 'Update WHITELIST_WALLETS');
    return;
  }

  const createRes = await fetch(`https://api.vercel.com/v10/projects/${VERCEL_PROJECT_ID}/env`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${VERCEL_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      key: 'WHITELIST_WALLETS',
      value,
      type: 'encrypted',
      target: ['production', 'preview', 'development']
    })
  });
  await assertOk(createRes, 'Create WHITELIST_WALLETS');
}

async function triggerRedeploy() {
  const deploymentsRes = await fetch(
    `https://api.vercel.com/v6/deployments?projectId=${VERCEL_PROJECT_ID}&target=production&limit=1`,
    {
      headers: { Authorization: `Bearer ${VERCEL_TOKEN}` }
    }
  );
  await assertOk(deploymentsRes, 'List deployments');

  const deployments = await deploymentsRes.json();

  if (!deployments.deployments || deployments.deployments.length === 0) {
    return false;
  }

  const latestDeployment = deployments.deployments[0];
  const deployRes = await fetch('https://api.vercel.com/v13/deployments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${VERCEL_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: 'gbot-wallet',
      target: 'production',
      gitSource: latestDeployment.meta?.githubCommitSha
        ? {
            type: 'github',
            ref: latestDeployment.meta.githubCommitRef || 'main',
            repoId: latestDeployment.meta.githubRepoId
          }
        : undefined
    })
  });
  await assertOk(deployRes, 'Trigger redeploy');

  return true;
}

export default async function handler(req, res) {
  applyCors(req, res);

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { adminAddress, signature, challengeId, walletToAdd } = req.body || {};

  if (!adminAddress || !signature || !challengeId || !walletToAdd) {
    return res.status(400).json({ error: 'Missing required parameters' });
  }

  try {
    ensureAdminEnv();

    if (!ethers.isAddress(adminAddress)) {
      return res.status(400).json({ error: 'Invalid admin wallet address' });
    }

    if (!ethers.isAddress(walletToAdd)) {
      return res.status(400).json({ error: 'Invalid wallet address' });
    }

    await verifyChallengeSignature({
      address: adminAddress,
      action: 'admin:add-wallet',
      signature,
      challengeId,
      payload: {
        walletToAdd: walletToAdd.toLowerCase()
      }
    });

    if (adminAddress.toLowerCase() !== ADMIN_WALLET) {
      return res.status(403).json({ error: 'Admin permission required' });
    }

    const whitelist = getWhitelist();
    const normalizedWallet = walletToAdd.toLowerCase();

    if (whitelist.includes(normalizedWallet)) {
      return res.status(400).json({ error: 'Wallet already exists in whitelist' });
    }

    whitelist.push(normalizedWallet);

    await updateEnvVariable(whitelist);
    const redeployed = await triggerRedeploy();

    return res.status(200).json({
      success: true,
      message: `Added ${walletToAdd}`,
      whitelist,
      redeployed,
      note: redeployed
        ? 'Redeploy triggered automatically, effective in about 30 seconds.'
        : 'Environment variable updated. Please redeploy manually.'
    });
  } catch (error) {
    console.error('add-wallet error:', error);
    const message = error?.message || 'Operation failed';
    const isAuthError = /challenge|signature|address mismatch|action mismatch|payload mismatch|missing signature|missing challengeid/i.test(message);
    return res.status(isAuthError ? 401 : 500).json({ error: `Operation failed: ${message}` });
  }
}
