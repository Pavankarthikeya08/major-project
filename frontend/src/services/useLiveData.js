import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { api } from './api.js';

export function useLiveData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let busy = false;
    async function refresh() {
      if (busy || controller.signal.aborted) return;
      busy = true;
      try {
        const result = await api.get(path, { timeout: 10000, signal: controller.signal });
        setData(result.data);
        setError('');
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.response?.data?.error || 'Could not load data.');
      } finally { busy = false; }
    }
    const url = new URL(api.defaults.baseURL, window.location.origin);
    const socket = io(url.origin, { auth: { token: localStorage.getItem('rootx_token') } });
    socket.on('rootx:change', refresh);
    const timer = setInterval(refresh, 5000);
    refresh();
    return () => { controller.abort(); socket.disconnect(); clearInterval(timer); };
  }, [path, version]);
  return { data, error, reload: () => setVersion((current) => current + 1) };
}
