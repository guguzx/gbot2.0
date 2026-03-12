import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createLogEntry,
  getLogExactTime,
  sortLogsByExactTimeDesc
} from '../src/utils/logs.js';

test('createLogEntry produces unique ids and consistent exactTime', () => {
  const now = 1700000000000;
  const originalNow = Date.now;
  Date.now = () => now;
  try {
    const a = createLogEntry({ message: 'a', type: 'info' });
    const b = createLogEntry({ message: 'b', type: 'info' });

    assert.equal(a.exactTime, now);
    assert.equal(b.exactTime, now);
    assert.notEqual(a.id, b.id);
    assert.equal(typeof a.timestamp, 'string');
  } finally {
    Date.now = originalNow;
  }
});

test('sortLogsByExactTimeDesc keeps newest first for concurrent style logs', () => {
  const logs = [
    { id: '1', message: 'old', timestamp: '10:00:00', exactTime: 1000 },
    { id: '2', message: 'new', timestamp: '10:00:01', exactTime: 3000 },
    { id: '3', message: 'mid', timestamp: '10:00:00', exactTime: 2000 }
  ];

  const sorted = sortLogsByExactTimeDesc(logs);
  assert.deepEqual(sorted.map((x) => x.id), ['2', '3', '1']);
});

test('getLogExactTime falls back to exactTime then timestamp parsing', () => {
  assert.equal(getLogExactTime({ exactTime: 123 }), 123);
  assert.equal(getLogExactTime({ timestamp: 'invalid-time' }), 0);
});

