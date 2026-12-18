/**
 * Synchronous per-key locks for async UI operations.
 * Use these to close the gap before React state updates are rendered.
 */
export function acquireKeyedLock(locks: Set<string>, key: string): boolean {
  if (!key || locks.has(key)) return false;
  locks.add(key);
  return true;
}

export function releaseKeyedLock(locks: Set<string>, key: string): void {
  locks.delete(key);
}
