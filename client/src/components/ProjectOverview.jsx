function ProjectOverview({ overview, isLoading, error, onGenerate, onSelectFile, onStartTutor }) {
  if (isLoading) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 p-8 text-center">
        <span className="h-3 w-3 animate-ping rounded-full bg-indigo-400" />
        <p className="text-sm text-slate-300">
          Analyzing README, file tree, and key entry files with Gemini...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4 p-6">
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
        <button
          type="button"
          onClick={onGenerate}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="max-w-md space-y-1.5">
          <h3 className="text-base font-semibold text-white">Generate a Project Overview</h3>
          <p className="text-xs leading-relaxed text-slate-400">
            CodeSage will inspect this repository&apos;s README, folder layout, and key configuration
            or entry files to explain what it does and highlight where to start reading.
          </p>
        </div>
        <button
          type="button"
          onClick={onGenerate}
          className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500"
        >
          Generate Overview
        </button>
      </div>
    );
  }

  return (
    <div className="max-h-[560px] space-y-5 overflow-y-auto p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
            Project Summary
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{overview.summary}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onStartTutor && (
            <button
              type="button"
              onClick={onStartTutor}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              Start learning with the tutor
            </button>
          )}
          <button
            type="button"
            onClick={onGenerate}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
          >
            Regenerate
          </button>
        </div>
      </div>

      {overview.techStack.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
            Tech Stack
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {overview.techStack.map((item) => (
              <span
                key={item}
                className="rounded-md border border-slate-700 bg-slate-950/70 px-2.5 py-1 text-xs text-slate-200"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
          Architecture &amp; Structure
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{overview.architecture}</p>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
          Important Files &amp; Entry Points
        </h3>
        {overview.importantFiles.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            No specific entry-point files were highlighted for this repository.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {overview.importantFiles.map((file) => (
              <li key={file.path}>
                <button
                  type="button"
                  onClick={() => onSelectFile(file.path)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-left transition hover:border-indigo-500/60 hover:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-indigo-300">
                      {file.path}
                    </span>
                    <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-200">
                      {file.role}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{file.reason}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {overview.analyzedFiles?.length > 0 && (
        <div className="border-t border-slate-800 pt-3">
          <p className="text-[11px] text-slate-400">
            Key files inspected:{' '}
            <span className="font-mono text-slate-300">{overview.analyzedFiles.join(', ')}</span>
          </p>
        </div>
      )}
    </div>
  );
}

export default ProjectOverview;
