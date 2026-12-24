import assert from 'node:assert/strict';
import test from 'node:test';
import { acquireKeyedLock, releaseKeyedLock } from './keyedLock.ts';

test('a key can only be acquired once until it is released', () => {
  const locks = new Set<string>();
  assert.equal(acquireKeyedLock(locks, 'track-1'), true);
  assert.equal(acquireKeyedLock(locks, 'track-1'), false);
  releaseKeyedLock(locks, 'track-1');
  assert.equal(acquireKeyedLock(locks, 'track-1'), true);
});

test('independent keys can be locked concurrently', () => {
  const locks = new Set<string>();
  assert.equal(acquireKeyedLock(locks, 'track-1'), true);
  assert.equal(acquireKeyedLock(locks, 'track-2'), true);
  assert.deepEqual([...locks].sort(), ['track-1', 'track-2']);
});

test('empty keys are rejected and releasing an unknown key is harmless', () => {
  const locks = new Set<string>();
  assert.equal(acquireKeyedLock(locks, ''), false);
  assert.doesNotThrow(() => releaseKeyedLock(locks, 'missing'));
  assert.equal(locks.size, 0);
});
