import { useEffect, useRef, useState } from 'react';
import TutorMessage from './TutorMessage.jsx';

function TutorPanel({
  focusPath,
  messages,
  isLoading,
  error,
  hintLevel = 0,
  onStartSession,
  onSendMessage,
  onRequestHint,
  onRetry,
  onSelectCitation,
  onEndSession,
  canEndSession = false,
}) {
  const [input, setInput] = useState('');
  const listEndRef = useRef(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  function handleSubmit(e) {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    onSendMessage(trimmed);
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  return (
    <div className="flex h-[560px] flex-col rounded-2xl border border-slate-800 bg-slate-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-white">Socratic Tutor</h2>
        </div>
        <div className="flex items-center gap-2">
          <span
            title={focusPath || 'No file selected'}
            className="max-w-[160px] truncate rounded-full border border-slate-700 bg-slate-950/80 px-2.5 py-0.5 font-mono text-[11px] text-indigo-300"
          >
            Focus: {focusPath || 'none'}
          </span>
          {onEndSession && (
            <button
              type="button"
              onClick={onEndSession}
              disabled={!canEndSession || isLoading}
              className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              End session
            </button>
          )}
        </div>
      </div>

      <div
        aria-live="polite"
        className="flex-1 space-y-3 overflow-y-auto p-4"
      >
        {messages.length === 0 && !isLoading ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <div className="max-w-xs space-y-1.5">
              <p className="text-sm font-medium text-white">Ready to learn this codebase?</p>
              <p className="text-xs leading-relaxed text-slate-400">
                CodeSage will guide you with one focused question at a time, grounded in the file
                currently on screen.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartSession}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              Start session
            </button>
          </div>
        ) : (
          <>
            {messages.map((item) => (
              <TutorMessage
                key={item.id}
                item={item}
                onSelectCitation={onSelectCitation}
              />
            ))}
            {isLoading && (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2 w-2 animate-ping rounded-full bg-indigo-400" />
                <span>CodeSage is thinking...</span>
              </div>
            )}
            <div ref={listEndRef} />
          </>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mx-4 mb-2 flex items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          <span className="line-clamp-2">{error}</span>
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            className="shrink-0 rounded-md border border-rose-400/40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
          >
            Retry
          </button>
        </div>
      )}

      {messages.length > 0 && (
        <form onSubmit={handleSubmit} className="border-t border-slate-800 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onRequestHint}
              disabled={isLoading || hintLevel >= 3}
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {hintLevel === 0
                ? 'Hint (1/3)'
                : hintLevel === 1
                ? 'Hint (2/3)'
                : hintLevel === 2
                ? 'Show explanation (3/3)'
                : 'Explanation shown (3/3)'}
            </button>
          </div>
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              placeholder="Answer the question or ask about this file... (Enter to send, Shift+Enter for newline)"
              className="flex-1 resize-none rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default TutorPanel;
