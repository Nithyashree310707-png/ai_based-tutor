import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchRepoFile, importRepository } from './api/repoApi.js';
import { generateProjectOverview } from './api/aiApi.js';
import { fetchTutorSummary, formatFriendlyApiError, sendTutorTurn } from './api/tutorApi.js';
import RepoImportForm from './components/RepoImportForm.jsx';
import FileTree from './components/FileTree.jsx';
import ReadmeViewer from './components/ReadmeViewer.jsx';
import CodeViewer from './components/CodeViewer.jsx';
import ProjectOverview from './components/ProjectOverview.jsx';
import TutorPanel from './components/TutorPanel.jsx';
import LearningSummary from './components/LearningSummary.jsx';

const EXAMPLE_REPOS = [
  'https://github.com/sindresorhus/is',
  'https://github.com/expressjs/cors',
  'https://github.com/pallets/click',
];

const STATUS = {
  LOADING: 'loading',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
};

const TABS = {
  README: 'readme',
  OVERVIEW: 'overview',
  CODE: 'code',
  TUTOR: 'tutor',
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

  const fileCacheRef = useRef(new Map());
  const [exploredPaths, setExploredPaths] = useState([]);
  const [highlightRange, setHighlightRange] = useState(null);

  const [tutorMessages, setTutorMessages] = useState([]);
  const [tutorConcepts, setTutorConcepts] = useState([]);
  const [hintLevel, setHintLevel] = useState(0);
  const [hintsUsedCount, setHintsUsedCount] = useState(0);
  const [verdictCounts, setVerdictCounts] = useState({ correct: 0, partial: 0, incorrect: 0 });
  const [isTutorLoading, setIsTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState('');
  const tutorAbortRef = useRef(null);

  const [showSummary, setShowSummary] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [summaryMsgCount, setSummaryMsgCount] = useState(0);
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const summaryAbortRef = useRef(null);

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
      tutorAbortRef.current?.abort();
      summaryAbortRef.current?.abort();
    };
  }, [checkBackendHealth]);

  async function handleImport(url) {
    if (
      tutorMessages.some((m) => m.role === 'user' || m.role === 'tutor') &&
      !window.confirm('Importing a new repository will reset your current tutor session. Continue?')
    ) {
      return;
    }

    fileAbortRef.current?.abort();
    overviewAbortRef.current?.abort();
    tutorAbortRef.current?.abort();
    setIsImporting(true);
    setImportError('');

    try {
      const data = await importRepository(url);
      fileCacheRef.current = new Map();
      setRepoData(data);
      setSelectedPath('');
      setFileData(null);
      setFileError('');
      setIsLoadingFile(false);
      setHighlightRange(null);
      setExploredPaths([]);
      setOverviewData(null);
      setOverviewError('');
      setIsGeneratingOverview(false);
      setTutorMessages([]);
      setTutorConcepts([]);
      setHintLevel(0);
      setHintsUsedCount(0);
      setVerdictCounts({ correct: 0, partial: 0, incorrect: 0 });
      setTutorError('');
      setIsTutorLoading(false);
      setShowSummary(false);
      setSummaryData(null);
      setSummaryMsgCount(0);
      setSummaryError('');
      setActiveTab(TABS.README);
    } catch (err) {
      setImportError(formatFriendlyApiError(err, 'Could not import repository.'));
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

  async function handleSelectFile(path, { switchToCode = true, range = null } = {}) {
    if (!repoData?.repo) {
      return;
    }

    setSelectedPath(path);
    setHighlightRange(range);
    if (switchToCode) {
      setActiveTab(TABS.CODE);
    }

    if (tutorMessages.length > 0 && path !== selectedPath) {
      setTutorMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.kind === 'divider' && last.filePath === path) {
          return prev;
        }
        return [
          ...prev,
          { id: `div-${Date.now()}-${Math.random()}`, kind: 'divider', filePath: path },
        ];
      });
    }

    const cached = fileCacheRef.current.get(path);
    if (cached) {
      setFileData(cached);
      setFileError('');
      setIsLoadingFile(false);
      return;
    }

    fileAbortRef.current?.abort();
    const controller = new AbortController();
    fileAbortRef.current = controller;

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
      fileCacheRef.current.set(path, file);
      setFileData(file);
      if (!file.isBinary && !file.tooLarge) {
        setExploredPaths((prev) => (prev.includes(path) ? prev : [...prev, path]));
      }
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

  function buildTutorPayload(historyMessages, { mode = 'chat', nextHintLevel } = {}) {
    const treePaths = (repoData?.tree || [])
      .filter((entry) => entry.type === 'blob')
      .map((entry) => entry.path);
    const activeFile =
      fileData && !fileData.isBinary && !fileData.tooLarge
        ? { path: fileData.path, content: fileData.content }
        : undefined;

    return {
      repo: {
        owner: repoData.repo.owner,
        name: repoData.repo.name,
        fullName: repoData.repo.fullName,
        description: repoData.repo.description,
        language: repoData.repo.language,
      },
      treePaths,
      readmeExcerpt: repoData.readme?.content || '',
      overviewFiles: overviewData?.importantFiles?.map((f) => ({ path: f.path, role: f.role })) || [],
      currentFile: activeFile,
      exploredPaths,
      history: historyMessages
        .filter((m) => m.role === 'user' || m.role === 'tutor')
        .map((m) => ({
          role: m.role,
          text: m.question ? `${m.text}\n\nQuestion: ${m.question}` : m.text,
        })),
      mode,
      ...(mode === 'hint' ? { hintLevel: nextHintLevel } : {}),
    };
  }

  async function requestTutorTurn(historyMessages, { mode = 'chat', nextHintLevel } = {}) {
    if (!repoData?.repo) return;
    tutorAbortRef.current?.abort();
    const controller = new AbortController();
    tutorAbortRef.current = controller;

    setIsTutorLoading(true);
    setTutorError('');

    try {
      const reply = await sendTutorTurn(
        buildTutorPayload(historyMessages, { mode, nextHintLevel }),
        controller.signal
      );
      setTutorMessages((prev) => [
        ...prev,
        {
          id: `tutor-${Date.now()}-${Math.random()}`,
          role: 'tutor',
          kind: mode === 'hint' ? 'hint' : 'chat',
          hintLevel: mode === 'hint' ? nextHintLevel : undefined,
          text: reply.message,
          question: reply.question,
          citations: reply.citations,
          concepts: reply.concepts,
          evaluation: reply.evaluation,
        },
      ]);
      if (mode === 'hint') {
        setHintLevel(nextHintLevel);
        setHintsUsedCount((c) => c + 1);
      } else {
        setHintLevel(0);
        const v = reply.evaluation?.verdict;
        if (v === 'correct' || v === 'partial' || v === 'incorrect') {
          setVerdictCounts((prev) => ({ ...prev, [v]: prev[v] + 1 }));
        }
      }
      if (Array.isArray(reply.concepts) && reply.concepts.length > 0) {
        setTutorConcepts((prev) => Array.from(new Set([...prev, ...reply.concepts])));
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      setTutorError(formatFriendlyApiError(err, 'Could not reach CodeSage tutor.'));
    } finally {
      if (!controller.signal.aborted) {
        setIsTutorLoading(false);
      }
    }
  }

  function handleRequestHint() {
    if (hintLevel >= 3 || isTutorLoading) return;
    requestTutorTurn(tutorMessages, { mode: 'hint', nextHintLevel: hintLevel + 1 });
  }

  const learnerMessageCount = tutorMessages.filter((m) => m.role === 'user').length;

  async function handleGenerateSummary({ force = false } = {}) {
    if (!repoData?.repo || learnerMessageCount === 0) return;
    setShowSummary(true);
    if (!force && summaryData && summaryMsgCount === tutorMessages.length) {
      return;
    }

    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;
    setIsLoadingSummary(true);
    setSummaryError('');

    try {
      const treePaths = (repoData.tree || [])
        .filter((e) => e.type === 'blob')
        .map((e) => e.path);
      const summary = await fetchTutorSummary(
        {
          repo: repoData.repo,
          history: tutorMessages
            .filter((m) => m.role === 'user' || m.role === 'tutor')
            .map((m) => ({
              role: m.role,
              text: m.question ? `${m.text}\n\nQuestion: ${m.question}` : m.text,
            })),
          exploredPaths,
          concepts: tutorConcepts,
          hintsUsedCount,
          verdictCounts,
          treePaths,
        },
        controller.signal
      );
      setSummaryData(summary);
      setSummaryMsgCount(tutorMessages.length);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setSummaryError(formatFriendlyApiError(err, 'Could not generate learning summary.'));
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingSummary(false);
      }
    }
  }

  function handleEndSession() {
    if (learnerMessageCount === 0) return;
    if (!window.confirm('End this tutoring session and view your Learning Summary?')) return;
    handleGenerateSummary();
  }

  function handleStartNewSession() {
    setTutorMessages([]);
    setTutorConcepts([]);
    setHintLevel(0);
    setHintsUsedCount(0);
    setVerdictCounts({ correct: 0, partial: 0, incorrect: 0 });
    setTutorError('');
    setShowSummary(false);
    setSummaryData(null);
    setSummaryMsgCount(0);
    setSummaryError('');
  }

  function handleStartTutorSession() {
    requestTutorTurn([]);
  }

  function handleSendTutorMessage(text) {
    const userMsg = {
      id: `user-${Date.now()}-${Math.random()}`,
      role: 'user',
      text,
    };
    const nextHistory = [...tutorMessages, userMsg];
    setTutorMessages(nextHistory);
    requestTutorTurn(nextHistory);
  }

  function handleRetryTutor() {
    requestTutorTurn(tutorMessages);
  }

  function handleSelectCitation(citation) {
    handleSelectFile(citation.path, {
      switchToCode: true,
      range: citation.startLine
        ? { startLine: citation.startLine, endLine: citation.endLine || citation.startLine }
        : null,
    });
  }

  function handleAskTutorAboutFile(path) {
    setActiveTab(TABS.TUTOR);
    if (tutorMessages.length === 0) {
      requestTutorTurn([]);
    } else if (path && path !== selectedPath) {
      handleSelectFile(path, { switchToCode: false });
    }
  }

  async function handleStartLearningFromOverview() {
    const firstFile = overviewData?.importantFiles?.[0]?.path;
    if (firstFile) {
      await handleSelectFile(firstFile, { switchToCode: false });
    }
    setActiveTab(TABS.TUTOR);
    if (tutorMessages.length === 0) {
      requestTutorTurn([]);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70">
        <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center justify-between gap-4 px-6 py-4">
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

      <main className="mx-auto max-w-screen-2xl space-y-6 px-6 py-6">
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
              <div className="lg:col-span-5 xl:col-span-3">
                <FileTree
                  key={repoData.repo.fullName}
                  entries={repoData.tree}
                  truncated={repoData.treeTruncated}
                  selectedPath={selectedPath}
                  onSelectFile={handleSelectFile}
                />
              </div>

              <div className="lg:col-span-7 xl:col-span-5">
                <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 shadow-lg">
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-4 py-2.5">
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
                        <span className="max-w-[140px] truncate rounded bg-slate-950/60 px-1.5 py-0.5 font-mono text-[11px] font-normal text-indigo-200">
                          {selectedPath.split('/').pop()}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab(TABS.TUTOR)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition xl:hidden ${
                        activeTab === TABS.TUTOR
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      Tutor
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
                      onStartTutor={handleStartLearningFromOverview}
                    />
                  )}

                  {activeTab === TABS.CODE && (
                    <CodeViewer
                      file={fileData}
                      isLoading={isLoadingFile}
                      error={fileError}
                      selectedPath={selectedPath}
                      highlightRange={highlightRange}
                      onAskTutor={handleAskTutorAboutFile}
                    />
                  )}

                  {activeTab === TABS.TUTOR && (
                    <div className="xl:hidden">
                      {showSummary ? (
                        <LearningSummary
                          summary={summaryData}
                          isLoading={isLoadingSummary}
                          error={summaryError}
                          stats={{ questionsAnswered: learnerMessageCount, hintsUsed: hintsUsedCount }}
                          hasNewMessages={Boolean(summaryData && summaryMsgCount !== tutorMessages.length)}
                          onSelectFile={(path) => handleSelectFile(path, { switchToCode: true })}
                          onBackToSession={() => setShowSummary(false)}
                          onStartNewSession={handleStartNewSession}
                          onRegenerate={() => handleGenerateSummary({ force: true })}
                        />
                      ) : (
                        <TutorPanel
                          focusPath={selectedPath}
                          messages={tutorMessages}
                          isLoading={isTutorLoading}
                          error={tutorError}
                          hintLevel={hintLevel}
                          canEndSession={learnerMessageCount > 0}
                          onStartSession={handleStartTutorSession}
                          onSendMessage={handleSendTutorMessage}
                          onRequestHint={handleRequestHint}
                          onRetry={handleRetryTutor}
                          onSelectCitation={handleSelectCitation}
                          onEndSession={handleEndSession}
                        />
                      )}
                    </div>
                  )}
                </section>
              </div>

              <div className="hidden xl:col-span-4 xl:block">
                {showSummary ? (
                  <LearningSummary
                    summary={summaryData}
                    isLoading={isLoadingSummary}
                    error={summaryError}
                    stats={{ questionsAnswered: learnerMessageCount, hintsUsed: hintsUsedCount }}
                    hasNewMessages={Boolean(summaryData && summaryMsgCount !== tutorMessages.length)}
                    onSelectFile={(path) => handleSelectFile(path, { switchToCode: true })}
                    onBackToSession={() => setShowSummary(false)}
                    onStartNewSession={handleStartNewSession}
                    onRegenerate={() => handleGenerateSummary({ force: true })}
                  />
                ) : (
                  <TutorPanel
                    focusPath={selectedPath}
                    messages={tutorMessages}
                    isLoading={isTutorLoading}
                    error={tutorError}
                    hintLevel={hintLevel}
                    canEndSession={learnerMessageCount > 0}
                    onStartSession={handleStartTutorSession}
                    onSendMessage={handleSendTutorMessage}
                    onRequestHint={handleRequestHint}
                    onRetry={handleRetryTutor}
                    onSelectCitation={handleSelectCitation}
                    onEndSession={handleEndSession}
                  />
                )}
              </div>
            </div>
          </>
        ) : (
          <section className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-10 text-center">
            <h2 className="text-base font-medium text-slate-200">No repository imported yet</h2>
            <p className="mt-1 text-sm text-slate-400">
              Enter a public GitHub URL above to browse its folder structure, README, and source code.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {EXAMPLE_REPOS.map((url) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => handleImport(url)}
                  disabled={isImporting}
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-1.5 font-mono text-xs text-indigo-300 transition hover:border-indigo-500/60 hover:bg-slate-800 disabled:opacity-50"
                >
                  {url.replace('https://github.com/', '')}
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
