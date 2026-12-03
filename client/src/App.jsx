import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchRepoFile, importRepository } from './api/repoApi.js';
import { generateProjectOverview } from './api/aiApi.js';
import RepoImportForm from './components/RepoImportForm.jsx';
import FileTree from './components/FileTree.jsx';
import ReadmeViewer from './components/ReadmeViewer.jsx';
import CodeViewer from './components/CodeViewer.jsx';
import ProjectOverview from './components/ProjectOverview.jsx';

const STATUS = {
  LOADING: 'loading',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
};

const TABS = {
  README: 'readme',
  OVERVIEW: 'overview',
  CODE: 'code',
};

function App() {
  const [connectionState, setConnectionState] = useState(STATUS.LOADING);
  const [healthError, setHealthError] = useState('');

  const [repoData, setRepoData] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState('');

  const [activeTab, setActiveTab] = useState(TABS.README);
  const [selectedPath, setSelectedPath] = useState('');
  const [fileData, setFileData] = useState(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [fileError, setFileError] = useState('');
  const fileAbortRef = useRef(null);

  const [overviewData, setOverviewData] = useState(null);
  const [isGeneratingOverview, setIsGeneratingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const overviewAbortRef = useRef(null);

  const checkBackendHealth = useCallback(async (signal) => {
    setConnectionState(STATUS.LOADING);
    setHealthError('');

    try {
      const response = await fetch('/api/health', { signal });
      const data = await response.json().catch(() => null);

      if (!response.ok || data?.status !== 'ok') {
        const message = data?.message || `Unexpected response (HTTP ${response.status})`;
        throw new Error(message);
      }

      setConnectionState(STATUS.CONNECTED);
    } catch (err) {
      if (err.name === 'AbortError') {
        return;
      }
      setHealthError(err.message || 'Unable to reach the Express backend.');
      setConnectionState(STATUS.DISCONNECTED);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkBackendHealth(controller.signal);

    return () => {
      controller.abort();
      fileAbortRef.current?.abort();
      overviewAbortRef.current?.abort();
    };
  }, [checkBackendHealth]);

  async function handleImport(url) {
    fileAbortRef.current?.abort();
    overviewAbortRef.current?.abort();
    setIsImporting(true);
    setImportError('');

    try {
      const data = await importRepository(url);
      setRepoData(data);
      setSelectedPath('');
      setFileData(null);
      setFileError('');
      setIsLoadingFile(false);
      setOverviewData(null);
      setOverviewError('');
      setIsGeneratingOverview(false);
      setActiveTab(TABS.README);
    } catch (err) {
      setImportError(err.message || 'Could not import repository.');
    } finally {
      setIsImporting(false);
    }
  }

  async function handleGenerateOverview() {
    if (!repoData?.repo) {
      return;
    }

    overviewAbortRef.current?.abort();
    const controller = new AbortController();
    overviewAbortRef.current = controller;

    setIsGeneratingOverview(true);
    setOverviewError('');

    try {
      const overview = await generateProjectOverview(
        {
          repo: repoData.repo,
          tree: repoData.tree,
          readme: repoData.readme,
        },
        controller.signal
      );
      setOverviewData(overview);
    } catch (err) {
      if (err.name === 'AbortError') {
        return;
      }
      setOverviewError(err.message || 'Could not generate project overview.');
    } finally {
      if (!controller.signal.aborted) {
        setIsGeneratingOverview(false);
      }
    }
  }

  async function handleSelectFile(path) {
    if (!repoData?.repo) {
      return;
    }

    fileAbortRef.current?.abort();
    const controller = new AbortController();
    fileAbortRef.current = controller;

    setSelectedPath(path);
    setActiveTab(TABS.CODE);
    setIsLoadingFile(true);
    setFileError('');

    try {
      const file = await fetchRepoFile(
        {
          owner: repoData.repo.owner,
          repo: repoData.repo.name,
          path,
          ref: repoData.repo.defaultBranch,
        },
        controller.signal
      );
      setFileData(file);
    } catch (err) {
      if (err.name === 'AbortError') {
        return;
      }
      setFileData(null);
      setFileError(err.message || 'Could not load file contents.');
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingFile(false);
      }
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">CodeSage</h1>
            <p className="text-xs text-slate-400">
              AI-powered Socratic tutor for exploring unfamiliar GitHub repositories
            </p>
          </div>

          <div className="flex items-center gap-3">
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
              <span
                title={healthError}
                className="inline-flex items-center gap-2 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-300"
              >
                <span className="h-2 w-2 rounded-full bg-rose-400" />
                Backend Disconnected
              </span>
            )}

            <button
              type="button"
              onClick={() => checkBackendHealth()}
              disabled={connectionState === STATUS.LOADING}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Re-check
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        <RepoImportForm
          onImport={handleImport}
          isLoading={isImporting}
          error={importError}
        />

        {repoData ? (
          <>
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <a
                    href={repoData.repo.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-lg font-semibold text-indigo-400 hover:underline"
                  >
                    {repoData.repo.fullName}
                  </a>
                  {repoData.repo.description && (
                    <p className="mt-1 text-sm text-slate-300">{repoData.repo.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span className="rounded-md bg-slate-800 px-2.5 py-1">
                    Branch: <code className="text-indigo-300">{repoData.repo.defaultBranch}</code>
                  </span>
                  {repoData.repo.language && (
                    <span className="rounded-md bg-slate-800 px-2.5 py-1">
                      {repoData.repo.language}
                    </span>
                  )}
                  <span className="rounded-md bg-slate-800 px-2.5 py-1">
                    ★ {repoData.repo.stars.toLocaleString()}
                  </span>
                </div>
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <FileTree
                  key={repoData.repo.fullName}
                  entries={repoData.tree}
                  truncated={repoData.treeTruncated}
                  selectedPath={selectedPath}
                  onSelectFile={handleSelectFile}
                />
              </div>

              <div className="lg:col-span-7">
                <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 shadow-lg">
                  <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab(TABS.README)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeTab === TABS.README
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      README
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab(TABS.OVERVIEW)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeTab === TABS.OVERVIEW
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      Overview
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab(TABS.CODE)}
                      className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeTab === TABS.CODE
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span>Code Viewer</span>
                      {selectedPath && (
                        <span className="max-w-[180px] truncate rounded bg-slate-950/60 px-1.5 py-0.5 font-mono text-[11px] font-normal text-indigo-200">
                          {selectedPath.split('/').pop()}
                        </span>
                      )}
                    </button>
                  </div>

                  {activeTab === TABS.README && <ReadmeViewer readme={repoData.readme} />}

                  {activeTab === TABS.OVERVIEW && (
                    <ProjectOverview
                      overview={overviewData}
                      isLoading={isGeneratingOverview}
                      error={overviewError}
                      onGenerate={handleGenerateOverview}
                      onSelectFile={handleSelectFile}
                    />
                  )}

                  {activeTab === TABS.CODE && (
                    <CodeViewer
                      file={fileData}
                      isLoading={isLoadingFile}
                      error={fileError}
                      selectedPath={selectedPath}
                    />
                  )}
                </section>
              </div>
            </div>
          </>
        ) : (
          <section className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-10 text-center">
            <h2 className="text-base font-medium text-slate-200">No repository imported yet</h2>
            <p className="mt-1 text-sm text-slate-400">
              Enter a public GitHub URL above to browse its folder structure, README, and source code.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
