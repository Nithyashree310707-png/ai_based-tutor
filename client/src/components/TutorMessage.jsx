function renderInline(text) {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] text-indigo-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function SafeText({ text }) {
  if (!text) return null;
  const segments = String(text).split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2 text-xs leading-relaxed">
      {segments.map((seg, idx) => {
        if (seg.startsWith('```') && seg.endsWith('```') && seg.length >= 6) {
          const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/90 p-2.5 font-mono text-[11px] text-slate-200"
            >
              <code>{inner.trim()}</code>
            </pre>
          );
        }
        const lines = seg.split('\n');
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {lines.map((line, lIdx) => (
              <span key={lIdx}>
                {renderInline(line)}
                {lIdx < lines.length - 1 ? '\n' : null}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

const VERDICT_STYLES = {
  correct: {
    label: 'Correct',
    className: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  partial: {
    label: 'Partially right',
    className: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  incorrect: {
    label: 'Needs another look',
    className: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
};

function TutorMessage({ item, onSelectCitation }) {
  if (item.kind === 'divider') {
    return (
      <div className="flex items-center gap-2 py-1 text-[11px] text-slate-500">
        <span className="h-px flex-1 bg-slate-800" />
        <span className="truncate font-mono">Now viewing {item.filePath}</span>
        <span className="h-px flex-1 bg-slate-800" />
      </div>
    );
  }

  const isUser = item.role === 'user';
  const isHint = item.kind === 'hint';
  const verdictStyle = item.evaluation?.verdict ? VERDICT_STYLES[item.evaluation.verdict] : null;
  const misconceptions = item.evaluation?.misconceptions || [];

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 ${
          isUser
            ? 'bg-indigo-600 text-white'
            : isHint
            ? 'border border-amber-500/30 bg-amber-500/10 text-amber-100'
            : 'border border-slate-800 bg-slate-950/80 text-slate-200'
        }`}
      >
        <div className="mb-1 flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-wider opacity-85">
          <span>
            {isUser
              ? 'You'
              : isHint
              ? `Hint (${item.hintLevel || 1}/3)`
              : 'CodeSage Tutor'}
          </span>
          {!isUser && !isHint && verdictStyle && (
            <span className={`rounded-full border px-2 py-0.5 text-[10px] normal-case ${verdictStyle.className}`}>
              {verdictStyle.label}
            </span>
          )}
        </div>

        <SafeText text={item.text} />

        {!isUser && misconceptions.length > 0 && (
          <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-amber-200/90">
            {misconceptions.map((m, idx) => (
              <li key={idx}>{m}</li>
            ))}
          </ul>
        )}

        {!isUser && item.question && (
          <div className="mt-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs font-medium text-indigo-100">
            {renderInline(item.question)}
          </div>
        )}

        {!isUser && Array.isArray(item.citations) && item.citations.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {item.citations.map((c, idx) => {
              const label = c.startLine
                ? `${c.path}:${c.startLine}${c.endLine && c.endLine !== c.startLine ? `-${c.endLine}` : ''}`
                : c.path;
              return (
                <button
                  key={`${c.path}-${idx}`}
                  type="button"
                  onClick={() => onSelectCitation?.(c)}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-indigo-300 transition hover:border-indigo-500/60 hover:bg-slate-800"
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default TutorMessage;
