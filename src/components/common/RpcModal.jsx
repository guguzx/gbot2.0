import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { X } from 'lucide-react';
import { RECOMMENDED_RPCS } from '../../utils/constants';

/**
 * RPC 设置弹窗
 * @param {boolean} isOpen
 * @param {function} onClose
 * @param {string} currentRpcUrl
 * @param {function} onConnect (url, provider, networkName)
 * @param {Array|null} customRpcs
 */
const RpcModal = ({
  isOpen,
  onClose,
  currentRpcUrl = '',
  onConnect,
  customRpcs = null
}) => {
  const [tempRpcUrl, setTempRpcUrl] = useState(currentRpcUrl);
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState('');

  const rpcs = customRpcs || RECOMMENDED_RPCS;

  useEffect(() => {
    if (isOpen) {
      setTempRpcUrl(currentRpcUrl);
      setTestResults('');
    }
  }, [isOpen, currentRpcUrl]);

  if (!isOpen) return null;

  const handleTest = async (url) => {
    if (!url) {
      setTestResults('请输入 RPC URL');
      return;
    }

    setTesting(true);
    setTestResults('');

    try {
      const newProvider = new ethers.JsonRpcProvider(url);
      const network = await newProvider.getNetwork();
      const blockNumber = await newProvider.getBlockNumber();
      const networkName = network.name !== 'unknown' ? network.name : `Chain ${network.chainId}`;

      if (onConnect) {
        await onConnect(url, newProvider, networkName);
      }

      setTestResults(`连接成功！网络: ${networkName}，区块: ${blockNumber}`);
    } catch (err) {
      console.error('RPC 连接错误:', err);
      setTestResults(`连接失败: ${err?.message || '未知错误'}`);
    } finally {
      setTesting(false);
    }
  };

  const handleQuickConnect = async (url) => {
    setTempRpcUrl(url);
    await handleTest(url);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-[600px] max-w-[90vw]">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-black">RPC 设置</h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              RPC URL
            </label>
            <input
              type="text"
              value={tempRpcUrl}
              onChange={(e) => setTempRpcUrl(e.target.value)}
              className="w-full p-2 border rounded text-black focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="输入 RPC URL"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              快速选择
            </label>
            <div className="grid grid-cols-2 gap-2">
              {rpcs.map((rpc) => (
                <button
                  key={rpc.name}
                  onClick={() => handleQuickConnect(rpc.url)}
                  disabled={testing}
                  className="p-2 bg-gray-100 rounded hover:bg-gray-200 text-black transition-colors disabled:opacity-50"
                >
                  {rpc.name}
                </button>
              ))}
            </div>
          </div>

          {testResults && (
            <div className={`text-sm p-3 rounded ${
              testResults.includes('连接成功')
                ? 'bg-green-50 text-green-700'
                : 'bg-red-50 text-red-700'
            }`}>
              {testResults}
            </div>
          )}

          <div className="flex justify-end space-x-2 pt-2">
            <button
              onClick={onClose}
              className="px-4 py-2 border rounded hover:bg-gray-100 text-black transition-colors"
            >
              取消
            </button>
            <button
              onClick={() => handleTest(tempRpcUrl)}
              disabled={testing || !tempRpcUrl}
              className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 transition-colors"
            >
              {testing ? '测试中...' : '测试并连接'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RpcModal;
