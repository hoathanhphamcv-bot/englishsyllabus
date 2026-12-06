'use client';
import { useCallback, useEffect, useState } from 'react';

/** Tải dữ liệu khi trang mở; reload() để tải lại sau khi sửa */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [n, setN] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  useEffect(() => {
    let alive = true; setError('');
    run().then(d => { if (alive) setData(d); }).catch(e => { if (alive) setError(String(e?.message || e)); });
    return () => { alive = false; };
  }, [run, n]);
  return { data, error, reload: () => setN(x => x + 1) };
}
