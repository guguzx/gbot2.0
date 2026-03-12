import React from 'react';
import { Link } from 'react-router-dom';
import logo from '../../favicon.svg';

function Changelog() {
  return (
    <div className="min-h-screen bg-gray-100 flex justify-center p-8">
      <div className="w-full max-w-6xl">
        {/* 重要警告 - 单行显示 */}
        <div className="bg-red-100 border-2 border-red-500 rounded-lg p-4 mb-6">
          <div className="flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mr-2 text-red-800" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <span className="text-red-700 font-bold text-lg">重要警告：BOT的BUG造成的损失自行负责!!</span>
          </div>
        </div>
        
        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center">
              <img src={logo} alt="Logo" className="w-8 h-8 mr-2" />
              <h1 className="text-xl font-bold text-gray-900">更新日志</h1>
            </div>
            <Link
              to="/"
              className="px-4 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              返回应用
            </Link>
          </div>

          <div className="flex gap-6">
            {/* 左侧更新日志 */}
            <div className="flex-1 space-y-6">
              <div className="border-b pb-4">
                <h2 className="text-base font-semibold text-gray-900 mb-3">更新记录</h2>
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">2025.10.2</h3>
                    <ul className="space-y-1.5 text-sm text-gray-900">
                      <li className="flex items-start">
                        <span className="text-green-500 mr-2">•</span>
                        <span className="font-medium">优化了NFT查询模块的性能</span>
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        支持多链自动识别（ETH、BSC、Base、Polygon等）
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        实现分批并行查询，避免API速率限制
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        添加自动重试机制，提高查询成功率
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        优化针对Alchemy Free计划的配置
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        添加实时查询进度显示
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">2025.8.1</h3>
                    <ul className="space-y-1.5 text-sm text-gray-900">
                      <li className="flex items-start">
                        <span className="text-green-500 mr-2">•</span>
                        <span className="font-medium">上线NFT转移模块，已经简单测试归集和分发，请先小量测试</span>
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        支持ERC721和ERC1155标准NFT转移(1155待测试)
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        支持批量归集：将多个钱包的NFT集中到一个地址
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        支持按量分发：按指定数量分发NFT到多个地址
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        集成Alchemy API，支持NFT自动查询和显示
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">2025.6.5</h3>
                    <ul className="space-y-1.5 text-sm text-gray-900">
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        优化手动gas逻辑
                      </li>
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        优化了刷新余额逻辑
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">2025.4.23</h3>
                    <ul className="space-y-1.5 text-sm text-gray-900">
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        优化转账模块的日志显示
                      </li>
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        修复了一些分发模块的bug
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">2025.3.25</h3>
                    <ul className="space-y-1.5 text-sm text-gray-900">
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        增加disperse自定义导入钱包功能
                      </li>
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        测试自定义分发合约
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">2025.3.16</h3>
                    <ul className="space-y-1.5 text-sm text-gray-900">
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        修复hex中有交易金额的交易,出现的精度错误问题
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">2025.3.11</h3>
                    <ul className="space-y-1.5 text-sm text-gray-900">
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        增加了disperse分发功能
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        支持自定义RPC和合约自定义功能
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        支持多选分组功能，便于批量操作钱包
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-blue-500 mr-2">-</span>
                        支持土狗分发，步骤为授权+分发
                      </li>
                      <li className="flex items-start pl-6">
                        <span className="text-green-500 mr-2">-</span>
                        <span className="font-bold">已测试base网络正常使用,理论上evm都会正常</span>
                      </li>
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        修复hex模块gas不及时刷新的问题
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">2025.3.10</h3>
                    <ul className="space-y-1.5 text-sm text-gray-900">
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        转账增加ethers日志,方便查看交易状态
                      </li>
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        增加清空钱包功能<span className="text-red-600">(考虑刚上线,请先少部分勾选测试)</span>
                      </li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-700 mb-2">2025.3.1</h3>
                    <ul className="space-y-1.5 text-sm text-gray-900">
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        增加通配符功能，支持自动替换钱包地址
                      </li>
                      <li className="flex items-start">
                        <span className="text-blue-500 mr-2">•</span>
                        增加TX自动读取hex信息功能
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* 右侧使用注意事项 */}
            <div className="flex-1 border-l pl-6 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-red-600 mb-4">使用注意事项</h2>
                
                <div className="space-y-6">
                  {/* 使用说明 */}
                  <div className="bg-orange-50 rounded-lg p-4">
                    <h3 className="text-sm font-medium text-orange-800 mb-2">disperse模块说明</h3>
                    <ul className="space-y-2 text-sm text-orange-700">
                      <li className="flex items-start">
                        <span className="w-2 h-2 bg-orange-500 rounded-full mr-2 mt-1.5"></span>
                        <span className="text-red-600 font-bold">请先小额测试分发</span>
                      </li>
                    </ul>
                  </div>

                  {/* API模块说明 */}
                  <div className="bg-red-50 rounded-lg p-4">
                    <h3 className="text-sm font-medium text-red-800 mb-2">API模块说明</h3>
                    <ul className="space-y-2 text-sm text-red-700">
                      <li className="flex items-center">
                        <span className="w-2 h-2 bg-red-500 rounded-full mr-2"></span>
                        币安(BN)：支持提取<span className="font-bold">现货账户</span>
                      </li>
                      <li className="flex items-center">
                        <span className="w-2 h-2 bg-red-500 rounded-full mr-2"></span>
                        欧易(OK)：支持提取<span className="font-bold">资金账户</span>
                      </li>
                      <li className="flex items-center">
                        <span className="w-2 h-2 bg-red-500 rounded-full mr-2"></span>
                        使用完API后要删除!
                      </li>
                    </ul>
                  </div>

                  {/* 通配符使用说明 */}
                  <div className="bg-yellow-50 rounded-lg p-4">
                    <h3 className="text-sm font-medium text-yellow-800 mb-2">HEX模块说明</h3>
                    <ul className="space-y-2 text-sm text-yellow-700">
                      <li className="flex items-center">
                        <span className="w-2 h-2 bg-yellow-500 rounded-full mr-2"></span>
                        使用 &替换钱包地址,不包含0x
                      </li>
                    
                    </ul>
                  </div>

                  {/* NFT模块说明 */}
                  <div className="bg-purple-50 rounded-lg p-4">
                    <h3 className="text-sm font-medium text-purple-800 mb-2">NFT模块说明</h3>
                    <ul className="space-y-2 text-sm text-purple-700">
                      <li className="flex items-start">
                        <span className="w-2 h-2 bg-purple-500 rounded-full mr-2 mt-1.5"></span>
                        <span className="text-red-600 font-bold">请先小量测试NFT转移功能</span>
                      </li>
                      <li className="flex items-center">
                        <span className="w-2 h-2 bg-purple-500 rounded-full mr-2"></span>
                        支持ERC721和ERC1155标准NFT
                      </li>
                      <li className="flex items-center">
                        <span className="w-2 h-2 bg-purple-500 rounded-full mr-2"></span>
                        归集模式：多个钱包→单个地址
                      </li>
                      <li className="flex items-center">
                        <span className="w-2 h-2 bg-purple-500 rounded-full mr-2"></span>
                        分发模式：按数量分发到多个地址
                      </li>
                    </ul>
                  </div>

                  {/* 转账模块说明 */}
                  <div className="bg-blue-50 rounded-lg p-4">
                    <h3 className="text-sm font-medium text-blue-800 mb-2">转账模块说明</h3>
                    <ul className="space-y-2 text-sm text-blue-700">
                      <li className="flex items-center">
                        <span className="w-2 h-2 bg-blue-500 rounded-full mr-2"></span>
                        考虑到nonce问题,转账功能一转多建议开启<span className="text-red-600 font-bold">交易确认</span>功能
                      </li>
                      <li className="flex items-start">
                        <span className="w-2 h-2 bg-blue-500 rounded-full mr-2 mt-1.5"></span>
                        <span>
                          刷新钱包余额会<span className="font-bold">一次性刷新所有钱包</span>，如果导入钱包过多且RPC有限频，可能会导致<span className="font-bold text-red-600">错误</span>
                        </span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Changelog; 