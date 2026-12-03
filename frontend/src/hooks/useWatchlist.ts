import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'dropfund-watchlist';
const UPDATE_EVENT = 'dropfund-watchlist-updated';

function readWatchlist(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function useWatchlist() {
  const [watchlist, setWatchlist] = useState<string[]>(() => readWatchlist());

  useEffect(() => {
    const sync = () => setWatchlist(readWatchlist());
    window.addEventListener(UPDATE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(UPDATE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggleWatchlist = useCallback((campaignId: string) => {
    const current = readWatchlist();
    const next = current.includes(campaignId)
      ? current.filter((id) => id !== campaignId)
      : [campaignId, ...current];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(UPDATE_EVENT));
    return next.includes(campaignId);
  }, []);

  const isWatchlisted = useCallback((campaignId: string) => watchlist.includes(campaignId), [watchlist]);

  return { watchlist, isWatchlisted, toggleWatchlist };
}
