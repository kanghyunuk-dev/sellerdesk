'use client';

import { useEffect, useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
  };
}

function getHashTarget(): string | null {
  return window.location.hash.slice(1) || null;
}

export function useHashTarget(deps?: unknown): string | null {
  const id = useSyncExternalStore(subscribe, getHashTarget, () => null);

  useEffect(() => {
    if (id !== null) {
      document.getElementById(id)?.scrollIntoView({ block: 'center' });
    }
  }, [id, deps]);

  return id;
}
