import React, { createContext, useState, useEffect, lazy, Suspense } from 'react';
import { HashRouter, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import { Wallet, ArrowRightLeft, Code, Coins, ListPlus, ChevronDown, Droplets, History, Package, Shield } from 'lucide-react';
import { ethers } from 'ethers';
import logo from './favicon.svg';
import { readJsonResponse } from './src/utils/http';
import { buildApiUrl } from './src/utils/api';

// 懒加载页面组件
const WalletManager = lazy(() => import('./src/pages/WalletManager'));
const TransferManager = lazy(() => import('./src/pages/TransferManager'));
const HexCaller = lazy(() => import('./src/pages/HexCaller'));
const BatchWithdraw = lazy(() => import('./src/pages/BatchWithdraw'));
const BatchWithdrawOKX = lazy(() => import('./src/pages/BatchWithdrawOKX'));
const Combinator = lazy(() => import('./src/pages/Combinator'));
const FormatConverter = lazy(() => import('./src/pages/FormatConverter'));
const Changelog = lazy(() => import('./src/pages/Changelog'));
const Disperse = lazy(() => import('./src/pages/Disperse'));
const NFTManager = lazy(() => import('./src/pages/NFTManager'));
const AdminPanel = lazy(() => import('./src/pages/AdminPanel'));

const AUTH_SESSION_KEY = 'authSession';
const AUTH_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export const WalletContext = createContext(null);

function NavLink({ to, icon: Icon, children }) {
  return (
    <Link
      to={to}
      className="flex items-center h-12 px-2 border-b-2 border-transparent hover:border-gray-300 text-gray-900"
    >
      <Icon className="w-4 h-4 mr-1 text-gray-900" />
      <span className="text-sm">{children}</span>
    </Link>
  );
}

function TransferDropdownMenu() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div 
      className="relative inline-block text-left"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <div className="flex items-center h-12 px-2 border-b-2 border-transparent hover:border-gray-300 text-gray-900">
        <ArrowRightLeft className="w-4 h-4 mr-1 text-gray-900" />
        <span className="text-sm">批量转账</span>
        <ChevronDown className="w-4 h-4 ml-1 text-gray-900" />
      </div>

      {isOpen && (
        <div className="absolute z-10 w-40 py-1 mt-0 bg-white rounded-md shadow-lg ring-1 ring-black ring-opacity-5">
          <Link
            to="/transfer"
            className="block px-3 py-2 text-sm text-gray-900 hover:bg-gray-100"
          >
            批量转账
          </Link>
          <Link
            to="/disperse"
            className="block px-3 py-2 text-sm text-gray-900 hover:bg-gray-100"
          >
            Disperse分发
          </Link>
        </div>
      )}
    </div>
  );
}

function DropdownMenu() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div 
      className="relative inline-block text-left"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <div className="flex items-center h-12 px-2 border-b-2 border-transparent hover:border-gray-300 text-gray-900">
        <Coins className="w-4 h-4 mr-1 text-gray-900" />
        <span className="text-sm">API提币</span>
        <ChevronDown className="w-4 h-4 ml-1 text-gray-900" />
      </div>

      {isOpen && (
        <div className="absolute z-10 w-40 py-1 mt-0 bg-white rounded-md shadow-lg ring-1 ring-black ring-opacity-5">
          <Link
            to="/withdraw/binance"
            className="block px-3 py-2 text-sm text-gray-900 hover:bg-gray-100"
          >
            币安 API 提币
          </Link>
          <Link
            to="/withdraw/okx"
            className="block px-3 py-2 text-sm text-gray-900 hover:bg-gray-100"
          >
            OKX API 提币
          </Link>
        </div>
      )}
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center">
      <div className="text-xl text-gray-900">加载中...</div>
    </div>
  );
}

function App() {
  const [wallets, setWallets] = useState(() => {
    try {
      const saved = localStorage.getItem('wallets');
      return saved ? JSON.parse(saved) : [];
    } catch (err) {
      console.error('Failed to load wallets:', err);
      return [];
    }
  });

  const [provider, setProvider] = useState(null);
  const [rpcUrl, setRpcUrl] = useState(() => localStorage.getItem('lastRpcUrl') || '');
  const [networkName, setNetworkName] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userAddress, setUserAddress] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [bypassAuth, setBypassAuth] = useState(false);

  useEffect(() => {
    // 检查是否为格式转换页面
    const hash = window.location.hash.toLowerCase();
    const isFormatConverterPage = hash === '#/format-converter';
    setBypassAuth(isFormatConverterPage);
    
    if (!isFormatConverterPage) {
    checkAuthentication();
    } else {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('wallets', JSON.stringify(wallets));
    } catch (err) {
      console.error('Failed to save wallets:', err);
    }
  }, [wallets]);

  useEffect(() => {
    if (rpcUrl) {
      localStorage.setItem('lastRpcUrl', rpcUrl);
    }
  }, [rpcUrl]);

  // 自动连接已保存的RPC
  useEffect(() => {
    const initializeRpc = async () => {
      const savedRpcUrl = localStorage.getItem('lastRpcUrl');
      if (savedRpcUrl && !provider) {
        try {
          console.log('自动连接已保存的RPC:', savedRpcUrl);
          const newProvider = new ethers.JsonRpcProvider(savedRpcUrl);
          const network = await newProvider.getNetwork();
          setProvider(newProvider);
          setNetworkName(network.name || 'unknown');
          console.log('RPC自动连接成功，网络', network.name);
        } catch (err) {
          console.error('RPC自动连接失败:', err);
          // 如果自动连接失败，清理无效RPC URL
          localStorage.removeItem('lastRpcUrl');
          setRpcUrl('');
        }
      }
    };

    // 仅在认证完成后尝试连接RPC，避免阻塞应用启动
    if (isAuthenticated || bypassAuth) {
      initializeRpc();
    }
  }, [isAuthenticated, bypassAuth, provider]);

  const checkAuthentication = async () => {
    try {
      const rawSession = localStorage.getItem(AUTH_SESSION_KEY);
      if (!rawSession) return;

      const session = JSON.parse(rawSession);
      const { address, expiresAt } = session || {};
      if (!address || !expiresAt || Date.now() > expiresAt) {
        throw new Error('登录会话已过期');
      }

      const walletProvider = getProvider();
      if (!walletProvider) {
        throw new Error('需要安装钱包插件');
      }

      const accounts = await walletProvider.request({ method: 'eth_accounts' });
      if (!accounts?.[0] || accounts[0].toLowerCase() !== address.toLowerCase()) {
        throw new Error('当前钱包账号与已登录账号不一致');
      }

      const response = await fetch(buildApiUrl('/api/verify-wallet-status'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address })
      });
      const result = await readJsonResponse(response, '白名单状态校验失败');

      if (!result.isWhitelisted) {
        throw new Error('该钱包已不在白名单中');
      }

      setUserAddress(address);
      setIsAuthenticated(true);
      window.location.hash = '#/changelog';
    } catch (error) {
      console.error('Authentication check failed:', error);
      localStorage.removeItem(AUTH_SESSION_KEY);
      setIsAuthenticated(false);
      setUserAddress('');
      if (error.message && !error.message.includes('fetch')) {
        alert(error.message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // 获取钱包 provider（兼容多钱包）
  const getProvider = () => {
    if (window.okxwallet) return window.okxwallet;
    if (window.ethereum) return window.ethereum;
    return null;
  };

  const requestWalletSignature = async (walletProvider, address, message) => {
    const attempts = [
      // MetaMask/多数 EIP-1193 实现
      () => walletProvider.request({
        method: 'personal_sign',
        params: [message, address],
      }),
      // 部分钱包实现使用反向参数
      () => walletProvider.request({
        method: 'personal_sign',
        params: [address, message],
      }),
      // 最后兜底：ethers signer.signMessage
      async () => {
        const browserProvider = new ethers.BrowserProvider(walletProvider);
        const signer = await browserProvider.getSigner(address);
        return signer.signMessage(message);
      }
    ];

    let lastError;
    for (const signAttempt of attempts) {
      try {
        const signature = await signAttempt();
        if (typeof signature === 'string' && signature.startsWith('0x')) {
          return signature;
        }
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError || new Error('钱包签名失败');
  };

  const connectWallet = async () => {
    const provider = getProvider();
    if (!provider) {
      alert('请先安装钱包插件（OKX Wallet、MetaMask 等）');
      return;
    }

    try {
      const accounts = await provider.request({ method: 'eth_requestAccounts' });
      const address = accounts[0];

      const challengeRes = await fetch(buildApiUrl('/api/auth/challenge'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address,
          action: 'verify-wallet:login',
          payload: {}
        })
      });
      const challengePayload = await readJsonResponse(challengeRes, '获取挑战签名失败');

      const signature = await requestWalletSignature(
        provider,
        address,
        challengePayload.message
      );

      const response = await fetch(buildApiUrl('/api/verify-wallet'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address,
          signature,
          challengeId: challengePayload.challengeId
        })
      });

      const result = await readJsonResponse(response, '验证失败');

      const authData = {
        address,
        expiresAt: Date.now() + AUTH_SESSION_TTL_MS,
      };

      localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(authData));
      setIsAuthenticated(true);
      setUserAddress(address);
      window.location.hash = '#/changelog';

    } catch (error) {
      console.error('Connect wallet failed:', error);
      let errorMessage = '连接钱包失败';

      if (error.code === 4001) {
        errorMessage = '你已拒绝签名请求';
      } else if (error.code === -32002) {
        errorMessage = '请在钱包插件中处理待确认请求';
      } else if (error.message) {
        errorMessage = error.message;
      }

      alert(errorMessage);
    }
  };

  const disconnect = () => {
    localStorage.removeItem(AUTH_SESSION_KEY);
    setIsAuthenticated(false);
    setUserAddress('');
  };

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (!isAuthenticated && !bypassAuth) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="bg-white p-8 rounded-lg shadow-md">
          <img src={logo} alt="Logo" className="w-32 h-32 mx-auto mb-6" />
          <button
            onClick={connectWallet}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            连接钱包
          </button>
        </div>
      </div>
    );
  }

  return (
    <WalletContext.Provider 
      value={{
        wallets,
        setWallets,
        provider,
        setProvider,
        rpcUrl,
        setRpcUrl,
        networkName,
        setNetworkName
      }}
    >
      <HashRouter>
        <div className="min-h-screen bg-gray-100">
          <nav className="bg-white shadow-lg">
            <div className="max-w-7xl mx-auto px-4">
              <div className="flex justify-between h-12">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <img src={logo} alt="Logo" className="w-8 h-8" />
                  </div>
                  <div className="hidden sm:flex sm:space-x-2 ml-6">
                    {isAuthenticated ? (
                      <>
                    <NavLink to="/" icon={Wallet}>钱包管理</NavLink>
                    <TransferDropdownMenu />
                    <DropdownMenu />
                    <NavLink to="/hex" icon={Code}>HEX调用</NavLink>
                    <NavLink to="/combinator" icon={ListPlus}>组合工具</NavLink>
                    <NavLink to="/nft" icon={Package}>NFT管理</NavLink>
                      </>
                    ) : null}
                    <NavLink to="/format-converter" icon={Droplets}>格式转换</NavLink>
                  </div>
                </div>
                <div className="flex items-center space-x-4">
                  {isAuthenticated ? (
                    <>
                  <span className="text-sm text-gray-900">
                    {userAddress.slice(0, 6)}...{userAddress.slice(-4)}
                  </span>
                  <button
                    onClick={disconnect}
                    className="bg-red-600 text-white px-3 py-1 rounded text-xs hover:bg-red-700 transition-colors"
                  >
                    断开连接
                  </button>
                  <NavLink to="/changelog" icon={History}>更新日志</NavLink>
                  <NavLink to="/admin" icon={Shield}>管理</NavLink>
                    </>
                  ) : (
                    <button
                      onClick={connectWallet}
                      className="bg-blue-600 text-white px-3 py-1 rounded text-xs hover:bg-blue-700 transition-colors"
                    >
                      连接钱包
                    </button>
                  )}
                </div>
              </div>
            </div>
          </nav>

          <Suspense fallback={<LoadingSpinner />}>
            <Routes>
              <Route path="/format-converter" element={<FormatConverter />} />
              {isAuthenticated ? (
                <>
              <Route path="/" element={<WalletManager />} />
              <Route path="/transfer" element={<TransferManager />} />
              <Route path="/withdraw/binance" element={<BatchWithdraw />} />
              <Route path="/withdraw/okx" element={<BatchWithdrawOKX />} />
              <Route path="/hex" element={<HexCaller />} />
              <Route path="/combinator" element={<Combinator />} />
              <Route path="/changelog" element={<Changelog />} />
              <Route path="/disperse" element={<Disperse />} />
                              <Route path="/nft" element={<NFTManager />} />
                </>
              ) : null}
              <Route path="/admin" element={<AdminPanel />} />
              <Route path="*" element={isAuthenticated ? <Navigate to="/" /> : <Navigate to="/format-converter" />} />
            </Routes>
          </Suspense>
        </div>
      </HashRouter>
    </WalletContext.Provider>
  );
}

export default App;

