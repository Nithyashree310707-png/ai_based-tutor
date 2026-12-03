import { useMemo, useState } from 'react';
import { formatBytes } from '../utils/formatBytes.js';

function sortNodes(nodes) {
  return [...nodes].sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === 'tree' ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

function buildTree(entries) {
  const root = { name: '', path: '', type: 'tree', childrenMap: new Map() };

  for (const entry of entries) {
    const parts = entry.path.split('/').filter(Boolean);
    let current = root;

    parts.forEach((part, index) => {
      const isLast = index === parts.length - 1;
      const currentPath = parts.slice(0, index + 1).join('/');

      if (!current.childrenMap.has(part)) {
        current.childrenMap.set(part, {
          name: part,
          path: currentPath,
          type: isLast ? entry.type : 'tree',
          size: isLast ? entry.size : null,
          childrenMap: new Map(),
        });
      }

      current = current.childrenMap.get(part);
    });
  }

  function toSortedArray(node) {
    const children = Array.from(node.childrenMap.values()).map((child) => ({
      name: child.name,
      path: child.path,
      type: child.type,
      size: child.size,
      children: toSortedArray(child),
    }));
    return sortNodes(children);
  }

  return toSortedArray(root);
}

function TreeNode({ node, depth, expandedPaths, selectedPath, onToggleFolder, onSelectFile }) {
  const isFolder = node.type === 'tree';
  const isExpanded = expandedPaths.has(node.path);
  const isSelected = !isFolder && node.path === selectedPath;

  return (
    <li>
      {isFolder ? (
        <button
          type="button"
          onClick={() => onToggleFolder(node.path)}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className="flex w-full items-center gap-2 rounded-md py-1 pr-2 text-left text-sm text-slate-200 hover:bg-slate-800/70"
        >
          <span className="w-3 text-xs text-slate-400">{isExpanded ? '▾' : '▸'}</span>
          <span className="font-medium text-indigo-300">{node.name}/</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onSelectFile(node.path)}
          style={{ paddingLeft: `${depth * 14 + 24}px` }}
          className={`flex w-full items-center justify-between gap-2 rounded-md py-1 pr-2 text-left text-sm transition ${
            isSelected
              ? 'bg-indigo-600/25 text-indigo-200 ring-1 ring-indigo-500/50'
              : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
          }`}
        >
          <span className="truncate font-mono text-xs">{node.name}</span>
          <span className="shrink-0 text-[11px] text-slate-500">{formatBytes(node.size)}</span>
        </button>
      )}

      {isFolder && isExpanded && node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              expandedPaths={expandedPaths}
              selectedPath={selectedPath}
              onToggleFolder={onToggleFolder}
              onSelectFile={onSelectFile}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function FileTree({ entries, truncated, selectedPath, onSelectFile }) {
  const nodes = useMemo(() => buildTree(entries), [entries]);
  const [expandedPaths, setExpandedPaths] = useState(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');

  const fileEntries = useMemo(
    () => entries.filter((entry) => entry.type === 'blob'),
    [entries]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredFiles = useMemo(() => {
    if (!normalizedQuery) return [];
    return fileEntries
      .filter((entry) => entry.path.toLowerCase().includes(normalizedQuery))
      .slice(0, 100);
  }, [fileEntries, normalizedQuery]);

  function toggleFolder(path) {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }

  return (
    <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/80 shadow-lg">
      <header className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
        <h2 className="text-sm font-semibold text-white">File Structure</h2>
        <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
          {fileEntries.length} {fileEntries.length === 1 ? 'file' : 'files'}
        </span>
      </header>

      <div className="border-b border-slate-800/80 px-3 py-2.5">
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Filter files by path..."
          aria-label="Filter files by path"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {truncated && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-5 py-2 text-xs text-amber-300">
          This repository is very large; GitHub truncated the recursive tree listing.
        </div>
      )}

      <div className="max-h-[520px] overflow-y-auto p-3">
        {normalizedQuery ? (
          filteredFiles.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-400">
              No files match &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filteredFiles.map((entry) => {
                const isSelected = entry.path === selectedPath;
                return (
                  <li key={entry.path}>
                    <button
                      type="button"
                      onClick={() => onSelectFile(entry.path)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition ${
                        isSelected
                          ? 'bg-indigo-600/25 text-indigo-200 ring-1 ring-indigo-500/50'
                          : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                      }`}
                    >
                      <span className="truncate font-mono text-xs">{entry.path}</span>
                      <span className="shrink-0 text-[11px] text-slate-500">
                        {formatBytes(entry.size)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        ) : nodes.length === 0 ? (
          <p className="px-2 py-4 text-sm text-slate-400">No files found in this repository.</p>
        ) : (
          <ul className="space-y-0.5">
            {nodes.map((node) => (
              <TreeNode
                key={node.path}
                node={node}
                depth={0}
                expandedPaths={expandedPaths}
                selectedPath={selectedPath}
                onToggleFolder={toggleFolder}
                onSelectFile={onSelectFile}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default FileTree;
