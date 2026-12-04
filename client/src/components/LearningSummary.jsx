import { useState } from 'react';

function LearningSummary({
  summary,
  isLoading,
  error,
  stats,
  hasNewMessages,
  onSelectFile,
  onBackToSession,
  onStartNewSession,
  onRegenerate,
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!summary || !navigator.clipboard) return;
    const lines = [
      'CodeSage Learning Summary',
      '',
      summary.overview,
      '',
      `Questions answered: ${stats.questionsAnswered} | Hints used: ${stats.hintsUsed}`,
      '',
      'Concepts Covered:',
      ...(summary.conceptsCovered?.map((c) => `- ${c.concept}: ${c.note}`) || ['- None']),
      '',
      'Files Inspected:',
      ...(summary.filesInspected?.map((f) => `- ${f}`) || ['- None']),
      '',
      'Next Steps:',
      ...(summary.nextSteps?.map((s) => `- ${s.suggestion}${s.path ? ` (${s.path})` : ''}`) || ['- None']),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-[560px] flex-col items-center justify-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center">
        <span className="h-3 w-3 animate-ping rounded-full bg-indigo-400" />
        <p className="text-sm text-slate-300">Generating your learning summary...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-[560px] flex-col justify-center gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onRegenerate}
            className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={onBackToSession}
            className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Back to session
          </button>
        </div>
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="flex h-[560px] flex-col rounded-2xl border border-slate-800 bg-slate-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <h2 className="text-sm font-semibold text-white">Learning Summary</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-md border border-slate-700 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
          >
            {copied ? 'Copied!' : 'Copy summary'}
          </button>
          {hasNewMessages && (
            <button
              type="button"
              onClick={onRegenerate}
              className="rounded-md border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25"
            >
              Regenerate
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        <p className="leading-relaxed text-slate-200">{summary.overview}</p>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-400">Questions answered</div>
            <div className="mt-0.5 text-base font-semibold text-white">{stats.questionsAnswered}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-400">Hints used</div>
            <div className="mt-0.5 text-base font-semibold text-white">{stats.hintsUsed}</div>
          </div>
        </div>

        {summary.conceptsCovered?.length > 0 && (
          <div>
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
              Concepts Covered
            </h3>
            <ul className="space-y-1.5">
              {summary.conceptsCovered.map((item, idx) => (
                <li key={idx} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                  <span className="font-semibold text-white">{item.concept}:</span>{' '}
                  <span className="text-slate-300">{item.note}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {summary.filesInspected?.length > 0 && (
          <div>
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
              Files Inspected
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {summary.filesInspected.map((path) => (
                <button
                  key={path}
                  type="button"
                  onClick={() => onSelectFile(path)}
                  className="rounded-md border border-slate-700 bg-slate-950/80 px-2 py-1 font-mono text-[11px] text-indigo-300 hover:border-indigo-500/60 hover:bg-slate-800"
                >
                  {path}
                </button>
              ))}
            </div>
          </div>
        )}

        {summary.misconceptionsAddressed?.length > 0 && (
          <div>
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
              Misconceptions Worked Through
            </h3>
            <ul className="list-disc space-y-1 pl-4 text-slate-300">
              {summary.misconceptionsAddressed.map((m, idx) => (
                <li key={idx}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        {summary.nextSteps?.length > 0 && (
          <div>
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
              Recommended Next Steps
            </h3>
            <ul className="space-y-1.5">
              {summary.nextSteps.map((step, idx) => (
                <li key={idx} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-300">
                  <span>{step.suggestion}</span>
                  {step.path && (
                    <button
                      type="button"
                      onClick={() => onSelectFile(step.path)}
                      className="ml-2 inline-block rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300 hover:border-indigo-500/60"
                    >
                      {step.path}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={onBackToSession}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          Back to session
        </button>
        <button
          type="button"
          onClick={onStartNewSession}
          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          Start new session
        </button>
      </div>
    </div>
  );
}

export default LearningSummary;

