import { useMemo, useState } from 'react';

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

function formatBytes(bytes) {
  if (bytes == null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function TreeNode({ node, depth, expandedPaths, onToggleFolder }) {
  const isFolder = node.type === 'tree';
  const isExpanded = expandedPaths.has(node.path);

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
        <div
          style={{ paddingLeft: `${depth * 14 + 24}px` }}
          className="flex items-center justify-between gap-2 rounded-md py-1 pr-2 text-sm text-slate-300"
        >
          <span className="truncate font-mono text-xs">{node.name}</span>
          <span className="shrink-0 text-[11px] text-slate-500">{formatBytes(node.size)}</span>
        </div>
      )}

      {isFolder && isExpanded && node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              expandedPaths={expandedPaths}
              onToggleFolder={onToggleFolder}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function FileTree({ entries, truncated }) {
  const nodes = useMemo(() => buildTree(entries), [entries]);
  const [expandedPaths, setExpandedPaths] = useState(() => new Set());

  const fileCount = useMemo(
    () => entries.filter((entry) => entry.type === 'blob').length,
    [entries]
  );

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
          {fileCount} {fileCount === 1 ? 'file' : 'files'}
        </span>
      </header>

      {truncated && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-5 py-2 text-xs text-amber-300">
          This repository is very large; GitHub truncated the recursive tree listing.
        </div>
      )}

      <div className="max-h-[540px] overflow-y-auto p-3">
        {nodes.length === 0 ? (
          <p className="px-2 py-4 text-sm text-slate-400">No files found in this repository.</p>
        ) : (
          <ul className="space-y-0.5">
            {nodes.map((node) => (
              <TreeNode
                key={node.path}
                node={node}
                depth={0}
                expandedPaths={expandedPaths}
                onToggleFolder={toggleFolder}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default FileTree;
