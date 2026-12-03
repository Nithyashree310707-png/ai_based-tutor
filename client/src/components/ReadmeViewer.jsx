function ReadmeViewer({ readme }) {
  return (
    <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/80 shadow-lg">
      <header className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
        <h2 className="text-sm font-semibold text-white">
          {readme?.found ? readme.name : 'README'}
        </h2>
        {readme?.found && (
          <span className="font-mono text-xs text-slate-400">{readme.path}</span>
        )}
      </header>

      <div className="max-h-[540px] overflow-y-auto p-5">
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
    </section>
  );
}

export default ReadmeViewer;
