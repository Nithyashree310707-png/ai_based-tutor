import { useCallback, useEffect, useState } from 'react';

const STATUS = {
  LOADING: 'loading',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
};

function App() {
  const [connectionState, setConnectionState] = useState(STATUS.LOADING);
  const [healthInfo, setHealthInfo] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const checkBackendHealth = useCallback(async (signal) => {
    setConnectionState(STATUS.LOADING);
    setErrorMessage('');

    try {
      const response = await fetch('/api/health', { signal });
      const data = await response.json().catch(() => null);

      if (!response.ok || data?.status !== 'ok') {
        const message = data?.message || `Unexpected response (HTTP ${response.status})`;
        throw new Error(message);
      }

      setHealthInfo(data);
      setConnectionState(STATUS.CONNECTED);
    } catch (err) {
      if (err.name === 'AbortError') {
        return;
      }
      setHealthInfo(null);
      setErrorMessage(err.message || 'Unable to reach the Express backend.');
      setConnectionState(STATUS.DISCONNECTED);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkBackendHealth(controller.signal);

    return () => controller.abort();
  }, [checkBackendHealth]);

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <section className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
        <header className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
            Milestone 1 · Full-Stack Setup
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">CodeSage</h1>
          <p className="mt-2 text-sm text-slate-300">
            AI-powered Socratic tutor for learning unfamiliar GitHub repositories.
          </p>
        </header>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-slate-300">API Connection</span>

            {connectionState === STATUS.LOADING && (
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                Loading
              </span>
            )}

            {connectionState === STATUS.CONNECTED && (
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Backend Connected
              </span>
            )}

            {connectionState === STATUS.DISCONNECTED && (
              <span className="inline-flex items-center gap-2 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-300">
                <span className="h-2 w-2 rounded-full bg-rose-400" />
                Backend Disconnected
              </span>
            )}
          </div>

          {connectionState === STATUS.LOADING && (
            <p className="mt-3 text-sm text-slate-400">
              Checking <code className="text-slate-200">/api/health</code> via the Vite dev proxy...
            </p>
          )}

          {connectionState === STATUS.CONNECTED && healthInfo && (
            <dl className="mt-4 space-y-1.5 text-xs text-slate-300">
              <div className="flex justify-between">
                <dt className="text-slate-400">Service</dt>
                <dd className="font-mono text-emerald-300">{healthInfo.service}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Status</dt>
                <dd className="font-mono text-emerald-300">{healthInfo.status}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Server Time</dt>
                <dd className="font-mono text-slate-200">{healthInfo.timestamp}</dd>
              </div>
            </dl>
          )}

          {connectionState === STATUS.DISCONNECTED && (
            <div className="mt-3 text-sm text-rose-300">
              <p>Could not connect to the Express server through the Vite proxy.</p>
              {errorMessage && (
                <p className="mt-1 font-mono text-xs text-rose-400">Details: {errorMessage}</p>
              )}
              <p className="mt-2 text-xs text-slate-400">
                Make sure the backend is running (<code className="text-slate-200">npm run dev</code> in{' '}
                <code className="text-slate-200">server/</code>).
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end">
          <button
            type="button"
            onClick={() => checkBackendHealth()}
            disabled={connectionState === STATUS.LOADING}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {connectionState === STATUS.LOADING ? 'Checking...' : 'Re-check Connection'}
          </button>
        </div>
      </section>
    </main>
  );
}

export default App;
