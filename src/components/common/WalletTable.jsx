import React, { useState, useMemo } from 'react';
import { Search, Copy, RefreshCw } from 'lucide-react';

/**
 * 钱包表格组件
 * @param {Array} wallets - 钱包列表
 * @param {Set} selectedWallets - 已选中的钱包地址集合
 * @param {function} onSelectWallet - 选择钱包回调
 * @param {string} title - 表格标题
 * @param {boolean} singleSelect - 是否单选模式
 * @param {boolean} showBalance - 是否显示余额
 * @param {string} tokenSymbol - 代币符号
 * @param {function} onQueryBalance - 查询余额回调
 * @param {React.ReactNode} children - 子组件（可选，用于扩展）
 */
const WalletTable = ({
  wallets = [],
  selectedWallets = new Set(),
  onSelectWallet,
  title = '钱包列表',
  singleSelect = false,
  showBalance = true,
  tokenSymbol = 'ETH',
  onQueryBalance,
  children
}) => {
  const [selectedGroup, setSelectedGroup] = useState('全部');
  const [filter, setFilter] = useState('');
  const [showMultiGroupSelect, setShowMultiGroupSelect] = useState(false);
  const [selectedGroups, setSelectedGroups] = useState([]);

  // 获取所有分组
  const groups = useMemo(() => {
    const groupSet = new Set(['全部', ...wallets.map(w => w.group || '默认')]);
    return Array.from(groupSet);
  }, [wallets]);

  // 过滤钱包
  const filteredWallets = useMemo(() => {
    let result = wallets;
    
    // 按分组筛选
    if (selectedGroup !== '全部') {
      result = result.filter(w => (w.group || '默认') === selectedGroup);
    }
    
    // 按搜索筛选
    if (filter) {
      const lowerFilter = filter.toLowerCase();
      result = result.filter(w => 
        w.address.toLowerCase().includes(lowerFilter) || 
        (w.note && w.note.toLowerCase().includes(lowerFilter))
      );
    }
    
    return result;
  }, [wallets, selectedGroup, filter]);

  // 处理多分组选择
  const handleMultiGroupSelect = () => {
    if (selectedGroups.length === 0) return;
    
    const newSelected = new Set(selectedWallets);
    
    wallets.forEach(wallet => {
      const walletGroup = wallet.group || '默认';
      if (selectedGroups.includes(walletGroup)) {
        newSelected.add(wallet.address);
      }
    });
    
    onSelectWallet(newSelected);
    setSelectedGroups([]);
    setShowMultiGroupSelect(false);
  };

  // 处理全选/取消全选
  const handleSelectAll = (checked) => {
    const newSelected = new Set();
    if (checked) {
      filteredWallets.forEach(w => newSelected.add(w.address));
    }
    onSelectWallet(newSelected);
  };

  // 处理单个钱包选择
  const handleWalletSelect = (walletAddress) => {
    const newSelected = new Set(selectedWallets);
    
    if (singleSelect) {
      newSelected.clear();
      newSelected.add(walletAddress);
    } else {
      if (newSelected.has(walletAddress)) {
        newSelected.delete(walletAddress);
      } else {
        newSelected.add(walletAddress);
      }
    }
    
    onSelectWallet(newSelected);
  };

  // 复制地址到剪贴板
  const copyAddress = async (address) => {
    try {
      await navigator.clipboard.writeText(address);
    } catch (err) {
      console.error('复制失败:', err);
    }
  };

  // 格式化地址显示
  const formatAddress = (address) => {
    return `${address.substring(0, 8)}...${address.substring(address.length - 4)}`;
  };

  return (
    <div className="border rounded-lg overflow-hidden bg-white">
      {/* 表头 */}
      <div className="bg-gray-50 px-4 py-2 border-b flex justify-between items-center">
        <h3 className="text-lg font-semibold text-black">{title}</h3>
        <div className="flex space-x-2">
          {!singleSelect && (
            <>
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="px-2 py-1 border rounded text-sm text-black"
              >
                {groups.map(group => (
                  <option key={group} value={group}>
                    {group === '全部' ? '选择分组' : group}
                  </option>
                ))}
              </select>
              
              <button
                onClick={() => setShowMultiGroupSelect(!showMultiGroupSelect)}
                className="px-2 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
              >
                批量选择分组
              </button>
            </>
          )}
          
          {onQueryBalance && (
            <button
              onClick={onQueryBalance}
              className="flex items-center px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600"
            >
              <RefreshCw className="w-4 h-4 mr-1" />
              查询余额
            </button>
          )}
        </div>
      </div>
      
      {/* 批量分组选择面板 */}
      {!singleSelect && showMultiGroupSelect && (
        <div className="p-3 border-b bg-gray-50">
          <div className="mb-2 text-sm font-medium text-black">选择要批量添加的分组:</div>
          <div className="flex flex-wrap gap-2 mb-3">
            {groups.filter(g => g !== '全部').map(group => (
              <label key={group} className="flex items-center space-x-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedGroups.includes(group)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedGroups([...selectedGroups, group]);
                    } else {
                      setSelectedGroups(selectedGroups.filter(g => g !== group));
                    }
                  }}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <span className="text-sm text-black">{group}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleMultiGroupSelect}
              disabled={selectedGroups.length === 0}
              className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 text-sm"
            >
              选择这些分组的钱包
            </button>
          </div>
        </div>
      )}
      
      {/* 搜索框 */}
      <div className="px-4 py-2 border-b">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="搜索地址或备注"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full pl-10 px-3 py-1 border rounded text-black"
          />
        </div>
      </div>
      
      {/* 表格 */}
      <div className="overflow-auto max-h-[400px]">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50 sticky top-0">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider w-10">
                {!singleSelect && (
                  <input
                    type="checkbox"
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    checked={selectedWallets.size > 0 && selectedWallets.size === filteredWallets.length}
                    className="h-4 w-4 rounded border-gray-300"
                  />
                )}
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider">地址</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider">备注</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider">分组</th>
              {showBalance && (
                <th className="px-4 py-3 text-left text-xs font-medium text-black uppercase tracking-wider">余额</th>
              )}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredWallets.length === 0 ? (
              <tr>
                <td colSpan={showBalance ? 5 : 4} className="px-4 py-8 text-center text-gray-500">
                  暂无钱包数据
                </td>
              </tr>
            ) : (
              filteredWallets.map(wallet => (
                <tr key={wallet.address} className="hover:bg-gray-50">
                  <td className="px-4 py-2 whitespace-nowrap">
                    <input
                      type={singleSelect ? "radio" : "checkbox"}
                      checked={selectedWallets.has(wallet.address)}
                      onChange={() => handleWalletSelect(wallet.address)}
                      className="h-4 w-4 border-gray-300"
                      name={singleSelect ? "singleSelectGroup" : undefined}
                    />
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm font-mono text-black">
                    {formatAddress(wallet.address)}
                    <button
                      onClick={() => copyAddress(wallet.address)}
                      className="ml-1 text-gray-500 hover:text-gray-700"
                      title="复制地址"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-black">
                    {wallet.note || '-'}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-sm text-black">
                    {wallet.group || '默认'}
                  </td>
                  {showBalance && (
                    <td className="px-4 py-2 whitespace-nowrap text-sm text-black">
                      {wallet.balance || '0'} {tokenSymbol}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      
      {/* 扩展内容 */}
      {children}
    </div>
  );
};

export default WalletTable;
