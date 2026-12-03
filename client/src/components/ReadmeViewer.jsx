function ReadmeViewer({ readme }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/50 px-5 py-2.5">
        <span className="font-mono text-xs text-indigo-300">
          {readme?.found ? readme.name : 'README'}
        </span>
        {readme?.found && (
          <span className="font-mono text-xs text-slate-400">{readme.path}</span>
        )}
      </div>

      <div className="max-h-[520px] overflow-y-auto p-5">
        {readme?.found ? (
          <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200">
            {readme.content}
          </pre>
        ) : (
          <p className="text-sm text-slate-400">
            No README file was found in this repository.
          </p>
        )}
      </div>
    </div>
  );
}

export default ReadmeViewer;
