'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  const navigation = window.navigation;
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  navigation?.addEventListener('currententrychange', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
    navigation?.removeEventListener('currententrychange', onChange);
  };
}

function getHashTarget(): string | null {
  return window.location.hash.slice(1) || null;
}

export function useHashTarget(deps?: unknown): string | null {
  const id = useSyncExternalStore(subscribe, getHashTarget, () => null);
  const lastScrolledId = useRef<string | null>(null);

  useEffect(() => {
    if (id === null) {
      lastScrolledId.current = null;
      return;
    }
    if (lastScrolledId.current === id) return;

    const target = document.getElementById(id);
    if (!target) return;

    target.scrollIntoView({ block: 'center' });
    lastScrolledId.current = id;
  }, [id, deps]);

  return id;
}
