import { useEffect, useMemo, useRef, useState } from 'react';
import { formatBytes } from '../utils/formatBytes.js';

function CodeViewer({ file, isLoading, error, selectedPath, highlightRange, onAskTutor }) {
  const [copied, setCopied] = useState(false);
  const highlightRef = useRef(null);

  const lines = useMemo(() => {
    if (!file || file.isBinary || file.tooLarge) {
      return [];
    }
    return file.content.split(/\r?\n/);
  }, [file]);

  useEffect(() => {
    setCopied(false);
  }, [file?.path]);

  useEffect(() => {
    if (highlightRange?.startLine && highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightRange, file?.path]);

  async function handleCopy() {
    if (!file?.content || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(file.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center p-8 text-sm text-slate-400">
        Loading <code className="mx-1.5 text-indigo-300">{selectedPath}</code>...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-5">
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
      </div>
    );
  }

  if (!selectedPath || !file) {
    return (
      <div className="flex min-h-[320px] items-center justify-center p-8 text-center text-sm text-slate-400">
        Select a file from the File Structure panel to inspect its source code.
      </div>
    );
  }

  if (file.isBinary) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-5 text-sm text-slate-300">
          <p className="font-medium text-white">Binary file preview unavailable</p>
          <p className="mt-1 text-xs text-slate-400">
            <code className="text-slate-200">{file.path}</code> ({formatBytes(file.size)}) is a binary file and cannot be displayed as source code.
          </p>
        </div>
      </div>
    );
  }

  if (file.tooLarge) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-5 text-sm text-amber-200">
          <p className="font-medium">File too large to preview</p>
          <p className="mt-1 text-xs text-amber-300/90">
            <code className="text-amber-100">{file.path}</code> is {formatBytes(file.size)}, which exceeds the{' '}
            {formatBytes(file.maxBytes)} source preview limit.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/50 px-5 py-2.5">
        <span className="truncate font-mono text-xs text-indigo-300">{file.path}</span>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span>{lines.length} lines</span>
          <span>{formatBytes(file.size)}</span>
          {onAskTutor && (
            <button
              type="button"
              onClick={() => onAskTutor(file.path)}
              className="rounded-md border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/25"
            >
              Ask tutor
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-200 transition hover:bg-slate-800"
          >
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
      </div>

      <div className="max-h-[520px] overflow-auto bg-slate-950/70 py-3 font-mono text-xs leading-relaxed">
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, index) => {
              const lineNum = index + 1;
              const isHighlighted =
                highlightRange?.startLine &&
                lineNum >= highlightRange.startLine &&
                lineNum <= (highlightRange.endLine || highlightRange.startLine);
              return (
                <tr
                  key={index}
                  ref={lineNum === highlightRange?.startLine ? highlightRef : null}
                  className={isHighlighted ? 'bg-indigo-500/20' : 'hover:bg-slate-900/70'}
                >
                  <td className="w-12 select-none pr-4 pl-4 text-right align-top text-slate-600">
                    {lineNum}
                  </td>
                  <td className="whitespace-pre pr-4 text-slate-200">{line || ' '}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default CodeViewer;
