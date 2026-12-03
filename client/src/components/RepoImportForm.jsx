import { useState } from 'react';

function RepoImportForm({ onImport, isLoading, error }) {
  const [url, setUrl] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    onImport(url);
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-lg">
      <form onSubmit={handleSubmit} className="space-y-3">
        <label htmlFor="repo-url" className="block text-sm font-medium text-slate-200">
          Import a Public GitHub Repository
        </label>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="repo-url"
            type="text"
            inputMode="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://github.com/expressjs/express"
            disabled={isLoading}
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? 'Importing...' : 'Import Repository'}
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Paste any public <code className="text-slate-300">github.com/owner/repo</code> URL to load its file structure and README.
        </p>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300"
          >
            {error}
          </div>
        )}
      </form>
    </section>
  );
}

export default RepoImportForm;
