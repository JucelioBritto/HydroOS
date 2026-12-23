export interface PendingRecord { id: string; userId?: string; attempts?: number; [key: string]: unknown }
export function enqueueUnique<T extends PendingRecord>(queue: T[], item: T): T[] {
  return queue.some((existing) => existing.id === item.id) ? queue : [...queue, item];
}
export function splitQueueForUser<T extends PendingRecord>(queue: T[], userId: string, failedIds: Set<string>) {
  const synced: T[] = []; const remaining: T[] = [];
  for (const item of queue) {
    if (item.userId !== userId || failedIds.has(item.id)) remaining.push(item);
    else synced.push(item);
  }
  return { synced, remaining };
}
