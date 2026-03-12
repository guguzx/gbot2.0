import React, { useState, useCallback } from 'react';
import { Plus, Minus, Copy, RefreshCw } from 'lucide-react';

function Combinator() {
    const [columns, setColumns] = useState([
        { id: 1, content: '', separator: ',' }
    ]);
    const [result, setResult] = useState('');
    const [copied, setCopied] = useState(false);

    const addColumn = () => {
        setColumns([
            ...columns,
            {
                id: columns.length + 1,
                content: '',
                separator: ','
            }
        ]);
    };

    const removeColumn = (id) => {
        if (columns.length > 1) {
            setColumns(columns.filter(col => col.id !== id));
        }
    };

    const updateColumnContent = (id, content) => {
        setColumns(columns.map(col => 
            col.id === id ? { ...col, content } : col
        ));
    };

    const updateColumnSeparator = (id, separator) => {
        setColumns(columns.map(col => 
            col.id === id ? { ...col, separator } : col
        ));
    };

    const generateResult = useCallback(() => {
        const parsedColumns = columns.map(col => {
            const lines = col.content.trim().split('\n').filter(line => line.trim());
            return {
                lines,
                separator: col.separator
            };
        });

        const maxLines = Math.max(...parsedColumns.map(col => col.lines.length));

        const normalizedColumns = parsedColumns.map(col => {
            if (col.lines.length === 1 && maxLines > 1) {
                return {
                    ...col,
                    lines: Array(maxLines).fill(col.lines[0])
                };
            }
            return col;
        });

        const results = [];
        for (let i = 0; i < maxLines; i++) {
            const line = normalizedColumns.map((col, colIndex) => {
                const value = col.lines[i] || '';
                return value + (colIndex < normalizedColumns.length - 1 ? col.separator : '');
            }).join('');
            results.push(line);
        }

        setResult(results.join('\n'));
    }, [columns]);

    const copyToClipboard = async () => {
        try {
            await navigator.clipboard.writeText(result);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy text:', err);
        }
    };

    const clearAll = () => {
        setColumns(columns.map(col => ({ ...col, content: '' })));
        setResult('');
    };

    return (
        <div className="max-w-6xl mx-auto p-4 space-y-4 text-black">
            {/* 工具栏 */}
            <div className="flex gap-2 justify-between items-center bg-gray-50 p-3 rounded-lg">
                <div className="flex gap-2">
                    <button
                        onClick={addColumn}
                        className="flex items-center gap-1 px-3 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600"
                    >
                        <Plus size={20} />
                        添加列
                    </button>
                    <button
                        onClick={clearAll}
                        className="flex items-center gap-1 px-3 py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600"
                    >
                        <RefreshCw size={20} />
                        清空
                    </button>
                </div>
                <button
                    onClick={generateResult}
                    className="px-4 py-2 bg-green-500 text-white rounded-md hover:bg-green-600"
                >
                    生成结果
                </button>
            </div>

            {/* 结果区 */}
            <div className="border rounded-lg p-4 bg-white">
                <div className="flex justify-between items-center mb-2">
                    <span className="font-medium text-black">结果(如果只填写一行,会按填写做多行的补齐)</span>
                    <button
                        onClick={copyToClipboard}
                        className="flex items-center gap-1 px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-md text-black"
                    >
                        <Copy size={20} />
                        {copied ? '已复制' : '复制'}
                    </button>
                </div>
                <textarea
                    value={result}
                    readOnly
                    className="w-full h-32 border rounded-md px-3 py-2 font-mono text-sm bg-gray-50 text-black"
                    placeholder="生成的结果将显示在这里"
                />
            </div>

            {/* 列编辑区 */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {columns.map((column) => (
                    <div key={column.id} className="border rounded-lg p-4 space-y-2 bg-white">
                        <div className="flex justify-between items-center">
                            <span className="font-medium text-black">第 {column.id} 列</span>
                            <button
                                onClick={() => removeColumn(column.id)}
                                className="p-1 text-red-500 hover:bg-red-50 rounded-md"
                                disabled={columns.length === 1}
                            >
                                <Minus size={20} />
                            </button>
                        </div>
                        <div className="space-y-2">
                            <textarea
                                value={column.content}
                                onChange={(e) => updateColumnContent(column.id, e.target.value)}
                                className="w-full h-24 border rounded-md px-3 py-2 font-mono text-sm text-black"
                                placeholder="输入内容（每行一个）"
                            />
                            <input
                                type="text"
                                value={column.separator}
                                onChange={(e) => updateColumnSeparator(column.id, e.target.value)}
                                className="w-full border rounded-md px-3 py-2 text-sm text-black"
                                placeholder="分隔符"
                            />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default Combinator;