import React, { useState, useEffect, useMemo, useCallback } from "react";
import { ethers } from "ethers";
import { encryptPrivateKey, decryptPrivateKey, isEncrypted } from '../utils/crypto';
import RpcModal from '../components/common/RpcModal';
import { safeAdd, safeFormat, BigNumber } from '../utils/precision';
import { 
  Pencil, 
  Trash2, 
  RefreshCw, 
  Settings, 
  CheckCircle2, 
  AlertCircle,
  ChevronDown,
  Check,
  X,
  Download,
  Upload
} from "lucide-react";

const MAX_WALLETS = 500;

const WalletManager = () => {
  const [wallets, setWallets] = useState(() => {
    try {
      const saved = localStorage.getItem('wallets');
      return saved ? JSON.parse(saved) : [];
    } catch (err) {
      console.error('Failed to load wallets from localStorage:', err);
      return [];
    }
  });
  
  const [newWallets, setNewWallets] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [rpcUrl, setRpcUrl] = useState(() => localStorage.getItem('lastRpcUrl') || '');
  const [showRpcModal, setShowRpcModal] = useState(false);
  const [error, setError] = useState('');
  const [provider, setProvider] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('');
  const [selectedWallets, setSelectedWallets] = useState(new Set());
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingWallet, setEditingWallet] = useState(null);

  // 新增导出钱包功能
  const exportWallets = () => {
  try {
    // 解密私钥并创建CSV内容
    const content = wallets
      .map(w => {
        try {
          const decryptedKey = decryptPrivateKey(w.privateKey); // 解密私钥
          return `${decryptedKey},${w.note || ''},${w.group || '默认'}`;
        } catch (err) {
          console.error('Failed to decrypt wallet:', err);
          return null;
        }
      })
      .filter(line => line !== null) // 过滤掉解密失败的钱包
      .join('\n');

    // 创建并下载文件
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wallets-${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('Export failed:', err);
    setError('导出失败: ' + err.message);
  }
};

  // 新增导入文件功能
  const importFile = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target.result;
      setNewWallets(content);
    };
    reader.onerror = (e) => {
      setError('文件读取失败: ' + e.target.error);
    };
    reader.readAsText(file);

    // 重置input值以允许重复导入相同文件
    event.target.value = '';
  };

  const groups = useMemo(() => {
    const groupSet = new Set(['all', ...wallets.map(w => w.group || '默认')]);
    return Array.from(groupSet);
  }, [wallets]);

  const filteredWallets = useMemo(() => {
    if (selectedGroup === 'all') return wallets;
    return wallets.filter(w => (w.group || '默认') === selectedGroup);
  }, [wallets, selectedGroup]);

  const stats = useMemo(() => {
    // 使用精度安全的累加
    const totalBalance = wallets.reduce((sum, wallet) => {
      return safeAdd(sum, wallet.balance || '0');
    }, '0');

    const groupStats = wallets.reduce((acc, wallet) => {
      const group = wallet.group || '默认';
      if (!acc[group]) {
        acc[group] = {
          count: 0,
          balance: '0'
        };
      }
      acc[group].count += 1;
      acc[group].balance = safeAdd(acc[group].balance, wallet.balance || '0');
      return acc;
    }, {});

    return {
      totalWallets: wallets.length,
      totalBalance,
      groupStats
    };
  }, [wallets]);

  useEffect(() => {
    try {
      localStorage.setItem('wallets', JSON.stringify(wallets));
    } catch (err) {
      console.error('Failed to save wallets:', err);
    }
  }, [wallets]);

  useEffect(() => {
    const connectLastRpc = async () => {
      if (rpcUrl) {
        try {
          const newProvider = new ethers.JsonRpcProvider(rpcUrl);
          await newProvider.getNetwork();
          setProvider(newProvider);
          setConnectionStatus('连接成功');
        } catch (err) {
          console.error('Initial RPC connection failed:', err);
          setRpcUrl('');
          localStorage.removeItem('lastRpcUrl');
          setProvider(null);
          setConnectionStatus('连接失败');
        }
      }
    };
    connectLastRpc();
  }, [rpcUrl]);

  const getBalance = async (address) => {
    if (!provider || !address) return '0';
    try {
      const balance = await provider.getBalance(address);
      return ethers.formatEther(balance);
    } catch (err) {
      console.error('Failed to get balance:', err);
      return '0';
    }
  };

  const importWallets = async () => {
    if (!provider || !rpcUrl) {
      setError('请先设置并连接RPC节点');
      return;
    }

    // 验证provider是否真的可用
    try {
      await provider.getNetwork();
    } catch (err) {
      setError('RPC连接已断开，请重新连接');
      setProvider(null);
      return;
    }

    if (!newWallets.trim()) {
      setError('请输入钱包私钥');
      return;
    }

    const lines = newWallets.split('\n').filter(line => line.trim());
    
    if (wallets.length + lines.length > MAX_WALLETS) {
      setError(`超出最大钱包数量限制 (${MAX_WALLETS})`);
      return;
    }
    
    setIsLoading(true);
    setError('');
    
    try {
      const newWalletsList = [];
      const errors = [];
      
      for (const [index, line] of lines.entries()) {
        try {
          let [privateKey, note='', group='默认'] = line.split(',').map(item => item?.trim() || '');
          
          // 处理私钥格式
          if (!privateKey.startsWith('0x')) {
            privateKey = '0x' + privateKey;
          }
          privateKey = privateKey.replace(/\s+/g, '');
          
          // 验证私钥格式
          if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
            errors.push(`第 ${index + 1} 行: 无效的私钥格式`);
            continue;
          }

          try {
            const wallet = new ethers.Wallet(privateKey, provider);
            const address = await wallet.getAddress();
            
            if (wallets.some(w => w.address.toLowerCase() === address.toLowerCase())) {
              errors.push(`第 ${index + 1} 行: 钱包已存在`);
              continue;
            }
            
const balance = await getBalance(address);

// 加密私钥
const encryptedKey = encryptPrivateKey(privateKey);
if (!encryptedKey) {
  errors.push(`第 ${index + 1} 行: 私钥加密失败`);
  continue;
}

newWalletsList.push({
  address,
  privateKey: encryptedKey, // 存储加密后的私钥
  note,
  group,
  balance
});

          } catch (err) {
            errors.push(`第 ${index + 1} 行: ${err.message}`);
            continue;
          }
        } catch (err) {
          errors.push(`第 ${index + 1} 行: 解析失败`);
        }
      }
      if (newWalletsList.length > 0) {
        setWallets(prev => [...prev, ...newWalletsList]);
        setNewWallets('');
        setError(errors.length > 0 ? `导入完成，但存在以下问题：\n${errors.join('\n')}` : '');
      } else {
        setError(errors.length > 0 ? `导入失败：\n${errors.join('\n')}` : '没有有效的钱包可导入');
      }
    } catch (err) {
      console.error('Import failed:', err);
      setError('导入失败: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshBalances = async () => {
    if (!provider) {
      setError('请先连接RPC');
      return;
    }
    if (wallets.length === 0) return;
    
    setIsLoading(true);
    setError('');

    try {
      const updatedWallets = await Promise.all(
        wallets.map(async wallet => ({
          ...wallet,
          balance: await getBalance(wallet.address)
        }))
      );
      
      setWallets(updatedWallets);
      setError('');
    } catch (err) {
      console.error('Refresh failed:', err);
      setError('刷新余额失败');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedWallets.size === filteredWallets.length) {
      setSelectedWallets(new Set());
    } else {
      setSelectedWallets(new Set(filteredWallets.map(w => w.address)));
    }
  };

  const toggleWallet = (address) => {
    const newSelected = new Set(selectedWallets);
    if (newSelected.has(address)) {
      newSelected.delete(address);
    } else {
      newSelected.add(address);
    }
    setSelectedWallets(newSelected);
  };

  const deleteSelectedWallets = () => {
    setWallets(wallets.filter(w => !selectedWallets.has(w.address)));
    setSelectedWallets(new Set());
    setShowDeleteConfirm(false);
  };

  const deleteWallet = (address) => {
    setWallets(prev => prev.filter(w => w.address !== address));
  };

  const testAllRpcs = async () => {
    const testRpcs = [
      'https://eth-mainnet.g.alchemy.com/v2/demo',
      'https://rpc.ankr.com/eth',
      'https://cloudflare-eth.com',
      'https://bsc-dataseed1.bnbchain.org',
      'https://bsc-dataseed.binance.org',
      'https://polygon-rpc.com',
      'https://rpc-mainnet.matic.network'
    ];

    console.log('开始测试所有 RPC...');
    const results = [];
    
    for (const url of testRpcs) {
      console.log(`\n测试 RPC: ${url}`);
      try {
        const testProvider = new ethers.JsonRpcProvider(url);
        const network = await testProvider.getNetwork();
        const blockNumber = await testProvider.getBlockNumber();
        console.log('成功连接到网络:', {
          name: network.name,
          chainId: network.chainId,
          blockNumber
        });
        results.push(`✅ ${url} - 连接成功 (${network.name})`);
      } catch (err) {
        console.error('连接失败:', err.message);
        results.push(`❌ ${url} - 连接失败`);
      }
    }

    alert(results.join('\n'));
  };

  // RPC 连接回调
  const handleRpcConnect = useCallback((url, newProvider, networkName) => {
    setProvider(newProvider);
    setRpcUrl(url);
    setConnectionStatus(`已连接 (${networkName})`);
    localStorage.setItem('lastRpcUrl', url);
    setShowRpcModal(false);
    setError('');
  }, []);

  const DeleteConfirmModal = () => (
    <div className="fixed inset-0 flex items-center justify-center z-50" style={{backgroundColor: 'rgba(0, 0, 0, 0.5)'}}>
      <div className="bg-white rounded-lg p-6 w-96 space-y-4">
        <h3 className="text-lg font-medium text-gray-900">确认删除</h3>
        <p className="text-sm text-gray-600">
          确定要删除选中的 {selectedWallets.size} 个钱包吗？此操作无法撤销。
        </p>
        <div className="flex justify-end space-x-2 pt-4">
          <button
            onClick={() => setShowDeleteConfirm(false)}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded hover:bg-gray-200"
          >
            取消
          </button>
          <button
            onClick={deleteSelectedWallets}
            className="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600"
          >
            确认删除
          </button>
        </div>
      </div>
    </div>
  );

  const EditModal = () => {
    const [note, setNote] = useState(editingWallet?.note || '');
    const [group, setGroup] = useState(editingWallet?.group || '默认');

    const handleSave = () => {
      setWallets(prev => prev.map(w => 
        w.address === editingWallet.address 
          ? { ...w, note, group }
          : w
      ));
      setShowEditModal(false);
      setEditingWallet(null);
    };

    return (
      <div className="fixed inset-0 flex items-center justify-center z-50" style={{backgroundColor: 'rgba(0, 0, 0, 0.5)'}}>
        <div className="bg-white rounded-lg p-6 w-96 space-y-4">
          <h3 className="text-lg font-medium text-gray-900">编辑钱包信息</h3>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">备注</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1 w-full p-2 border rounded text-black"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700">分组</label>
              <input
                type="text"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                className="mt-1 w-full p-2 border rounded text-black"
              />
            </div>
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <button
              onClick={() => {
                setShowEditModal(false);
                setEditingWallet(null);
              }}
              className="px-4 py-2 text-gray-700 bg-gray-100 rounded hover:bg-gray-200"
            >
              取消
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
            >
              保存
            </button>
          </div>
        </div>
      </div>
    );
  };

  const StatsPanel = () => (
    <div className="bg-white rounded-lg shadow p-4 mb-4">
      <h3 className="text-lg font-medium mb-3 text-gray-900">钱包统计</h3>
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-blue-50 rounded p-3">
          <div className="text-sm text-blue-600">总钱包数</div>
          <div className="text-xl font-semibold text-blue-900">
            {stats.totalWallets} / {MAX_WALLETS}
          </div>
        </div>
        <div className="bg-green-50 rounded p-3">
          <div className="text-sm text-green-600">总余额</div>
          <div className="text-xl font-semibold text-green-900">
            {safeFormat(stats.totalBalance, 4)}
          </div>
        </div>
        <div className="bg-purple-50 rounded p-3">
          <div className="text-sm text-purple-600">分组数</div>
          <div className="text-xl font-semibold text-purple-900">
            {Object.keys(stats.groupStats).length}
          </div>
        </div>
      </div>
      
      <div className="mt-4">
        <h4 className="text-sm font-medium text-gray-700 mb-2">分组详情</h4>
        <div className="space-y-2">
          {Object.entries(stats.groupStats).map(([group, data]) => (
            <div key={group} className="flex justify-between items-center bg-gray-50 p-2 rounded">
              <span className="text-sm text-gray-600">{group}</span>
              <div className="flex space-x-4">
                <span className="text-sm text-gray-500">
                  {data.count} 个钱包
                </span>
                <span className="text-sm text-gray-800 font-medium">
                  {safeFormat(data.balance, 4)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const BatchActions = () => (
    <div className="flex items-center space-x-4 mb-4">
      <div className="flex items-center space-x-2">
        <label className="text-sm text-gray-600">选择分组:</label>
        <select
          value={selectedGroup}
          onChange={(e) => {
            setSelectedGroup(e.target.value);
            setSelectedWallets(new Set());
          }}
          className="px-3 py-1 border rounded text-black bg-gray-100"
        >
          {groups.map(group => (
            <option 
              key={group} 
              value={group}
            >
              {group === 'all' ? '全部分组' : group}
            </option>
          ))}
        </select>
      </div>
      
      {filteredWallets.length > 0 && (
        <>
          <button
            onClick={toggleSelectAll}
            className="px-3 py-1 text-sm border rounded hover:bg-gray-50 text-black"
          >
            {selectedWallets.size === filteredWallets.length ? '取消全选' : '全选'}
          </button>
          
          {selectedWallets.size > 0 && (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="flex items-center px-3 py-1 text-sm bg-red-500 text-white rounded hover:bg-red-600"
            >
              <Trash2 className="w-4 h-4 mr-1" />
              删除选中 ({selectedWallets.size})
            </button>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
          <pre className="whitespace-pre-wrap">{error}</pre>
        </div>
      )}

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">钱包管理</h2>
          <div className="flex items-center space-x-2 text-sm">
            <span className="text-gray-600">
              当前RPC: {rpcUrl ? `${rpcUrl.slice(0,20)}...` : '未连接'}
              {provider && <span className="ml-2 text-green-600">✓ 已连接</span>}
              <span className="ml-2">{connectionStatus}</span>
            </span>
            <button
              onClick={() => setShowRpcModal(true)}
              className="flex items-center px-3 py-1 bg-gray-500 text-white rounded hover:bg-gray-600 text-sm"
            >
              <Settings className="w-4 h-4 mr-1" />
              RPC设置
            </button>
          </div>
        </div>

        <StatsPanel />

        <textarea
          className="w-full p-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent min-h-[100px] text-gray-900"
          placeholder={`格式：私钥,备注,分组（每行一个）\n剩余可导入：${MAX_WALLETS - wallets.length} 个钱包`}
          value={newWallets}
          onChange={(e) => setNewWallets(e.target.value)}
        />
        
        <div className="flex space-x-2">
          <button
            onClick={importWallets}
            disabled={isLoading || !provider || !rpcUrl || wallets.length >= MAX_WALLETS}
            className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 flex items-center"
          >
            {wallets.length >= MAX_WALLETS && <AlertCircle className="w-4 h-4 mr-2" />}
            {isLoading ? '导入中...' : !provider ? 'RPC未连接' : wallets.length >= MAX_WALLETS ? '已达上限' : '导入'}
          </button>

          {/* 新增文件导入按钮 */}
          <label className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 cursor-pointer flex items-center">
            <input
              type="file"
              accept=".txt,.csv"
              onChange={importFile}
              className="hidden"
            />
            <Upload className="w-4 h-4 mr-2" />
            导入文件
          </label>

          {/* 新增导出按钮 */}
          <button
            onClick={exportWallets}
            disabled={wallets.length === 0}
            className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 flex items-center"
          >
            <Download className="w-4 h-4 mr-2" />
            导出钱包
          </button>

          <button
            onClick={refreshBalances}
            disabled={isLoading || wallets.length === 0 || !provider}
            className="flex items-center px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            {isLoading ? '刷新中...' : '刷新余额'}
          </button>
          
          {!provider && (
            <div className="ml-2 px-3 py-2 bg-yellow-100 text-yellow-800 rounded-md flex items-center text-sm">
              <AlertCircle className="w-4 h-4 mr-1" />
              导入钱包前请先连接RPC
            </div>
          )}
        </div>

        <BatchActions />

        <div className="overflow-x-auto">
          <table className="min-w-full bg-white">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-10">
                  选择
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">地址</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">备注</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">分组</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">余额</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredWallets.map((wallet) => (
                <tr 
                  key={wallet.address} 
                  className={`text-gray-900 ${
                    selectedWallets.has(wallet.address) ? 'bg-blue-50' : ''
                  }`}
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={selectedWallets.has(wallet.address)}
                      onChange={() => toggleWallet(wallet.address)}
                      className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                    />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-mono">{wallet.address}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">{wallet.note}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">{wallet.group || '默认'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">{safeFormat(wallet.balance, 4)}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <div className="flex space-x-2">
                      <button
                        className="text-blue-600 hover:text-blue-800"
                        onClick={() => {
                          setEditingWallet(wallet);
                          setShowEditModal(true);
                        }}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        className="text-red-600 hover:text-red-800"
                        onClick={() => deleteWallet(wallet.address)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <RpcModal 
        isOpen={showRpcModal}
        onClose={() => setShowRpcModal(false)}
        currentRpcUrl={rpcUrl}
        onConnect={handleRpcConnect}
      />
      {showDeleteConfirm && <DeleteConfirmModal />}
      {showEditModal && <EditModal />}
    </div>
  );
};

export default WalletManager;