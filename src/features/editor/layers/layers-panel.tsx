"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ChevronRight, Code2, Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import { countNodes } from "@/features/editor/document/tree";
import type { SVGElementNode } from "@/features/editor/editor.types";
import {
  selectDocument,
  selectSelectedIds,
  useEditorStore,
} from "@/features/editor/store/editor.store";

const rowButton =
  "flex size-6 shrink-0 items-center justify-center rounded-vf-sm text-vf-text-tertiary hover:bg-vf-surface-inset hover:text-vf-text focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-vf-accent";

/** Inline rename field; commits on Enter or blur, cancels on Escape. */
function RenameField({ node, onDone }: { node: SVGElementNode; onDone: () => void }) {
  const [value, setValue] = useState(node.name);
  const commit = () => {
    const name = value.trim();
    if (name && name !== node.name) {
      useEditorStore.getState().execute({ type: "rename", nodeId: node.id, from: node.name, to: name });
    }
    onDone();
  };
  return (
    <input
      autoFocus
      aria-label={`Rename ${node.name}`}
      value={value}
      maxLength={120}
      onChange={(event) => setValue(event.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
        if (event.key === "Escape") onDone();
        // Keep editor shortcuts (Delete, arrows…) out of the text field.
        event.stopPropagation();
      }}
      className="h-6 min-w-0 flex-1 rounded-vf-sm border border-vf-accent bg-vf-surface px-1 text-sm focus-visible:outline-none"
    />
  );
}

const LayerRow = memo(function LayerRow({
  node,
  depth,
  selected,
  expanded,
  onToggleExpand,
}: {
  node: SVGElementNode;
  depth: number;
  selected: ReadonlySet<string>;
  expanded: ReadonlySet<string>;
  onToggleExpand: (id: string) => void;
}) {
  const rowRef = useRef<HTMLLIElement>(null);
  const [renaming, setRenaming] = useState(false);
  const isSelected = selected.has(node.id);
  const isGroup = node.type === "group";
  const isOpen = isGroup && expanded.has(node.id);

  // Keep a selection made on the canvas visible in the list.
  useEffect(() => {
    if (isSelected) rowRef.current?.scrollIntoView({ block: "nearest" });
  }, [isSelected]);

  const swatch = node.paint.fill && node.paint.fill !== "none" ? node.paint.fill : undefined;
  const { execute } = useEditorStore.getState();

  return (
    <>
      <li
        ref={rowRef}
        className={`group flex h-8 items-center gap-1.5 pr-1 text-sm ${
          isSelected ? "bg-vf-accent-soft text-vf-accent" : "hover:bg-vf-surface-muted"
        } ${node.visible ? "" : "text-vf-text-tertiary"}`}
        style={{ paddingLeft: 8 + depth * 14 }}
      >
        {isGroup ? (
          <button
            type="button"
            onClick={() => onToggleExpand(node.id)}
            aria-label={isOpen ? `Collapse ${node.name}` : `Expand ${node.name}`}
            aria-expanded={isOpen}
            className="flex size-5 items-center justify-center rounded-vf-sm text-vf-text-tertiary hover:text-vf-text focus-visible:outline-2 focus-visible:outline-vf-accent"
          >
            <ChevronRight aria-hidden className={`size-3.5 transition-transform ${isOpen ? "rotate-90" : ""}`} />
          </button>
        ) : (
          <span aria-hidden className="size-5" />
        )}
        <span
          aria-hidden
          className="size-3 shrink-0 rounded-sm border border-vf-border-strong"
          style={{ background: swatch }}
        />
        {renaming ? (
          <RenameField node={node} onDone={() => setRenaming(false)} />
        ) : (
          <button
            type="button"
            onClick={(event) => {
              const store = useEditorStore.getState();
              if (event.ctrlKey || event.metaKey || event.shiftKey) store.toggleSelection(node.id);
              else store.select(node.id);
            }}
            onDoubleClick={() => setRenaming(true)}
            aria-current={isSelected ? "true" : undefined}
            title="Click to select · Ctrl/Shift-click to add · double-click to rename"
            className="min-w-0 flex-1 truncate rounded-vf-sm text-left focus-visible:outline-2 focus-visible:outline-vf-accent"
          >
            {node.name}
          </button>
        )}
        {node.type === "raw" && (
          <Code2 aria-label="Kept as markup; cannot be restyled" className="size-3.5 shrink-0 text-vf-text-tertiary" />
        )}
        <button
          type="button"
          onClick={() => execute({ type: "setLocked", nodeId: node.id, locked: !node.locked })}
          aria-label={node.locked ? `Unlock ${node.name}` : `Lock ${node.name}`}
          title={node.locked ? "Unlock" : "Lock"}
          className={`${rowButton} ${node.locked ? "" : "opacity-0 group-hover:opacity-100"}`}
        >
          {node.locked ? <Lock aria-hidden className="size-3.5" /> : <LockOpen aria-hidden className="size-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => execute({ type: "setVisibility", nodeId: node.id, visible: !node.visible })}
          aria-label={node.visible ? `Hide ${node.name}` : `Show ${node.name}`}
          title={node.visible ? "Hide" : "Show"}
          className={`${rowButton} ${node.visible ? "opacity-0 group-hover:opacity-100" : ""}`}
        >
          {node.visible ? <Eye aria-hidden className="size-3.5" /> : <EyeOff aria-hidden className="size-3.5" />}
        </button>
      </li>
      {isOpen &&
        [...node.children].reverse().map((child) => (
          <LayerRow
            key={child.id}
            node={child}
            depth={depth + 1}
            selected={selected}
            expanded={expanded}
            onToggleExpand={onToggleExpand}
          />
        ))}
    </>
  );
});

/** Layer list, topmost layer first (reverse paint order, as in design tools). */
export function LayersPanel() {
  const document = useEditorStore(selectDocument);
  const selectedIds = useEditorStore(selectSelectedIds);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  if (!document) return null;
  const selected = new Set(selectedIds);

  const toggleExpand = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <aside
      aria-label="Layers"
      data-tour="editor-layers"
      className="hidden w-60 shrink-0 flex-col border-r border-vf-border bg-vf-surface lg:flex"
    >
      <header className="flex h-10 shrink-0 items-center justify-between border-b border-vf-border px-3">
        <h2 className="text-sm font-medium">Layers</h2>
        <span className="font-mono text-xs tabular-nums text-vf-text-tertiary">
          {countNodes(document.elements)}
        </span>
      </header>
      {document.elements.length === 0 ? (
        <p className="p-3 text-sm text-vf-text-secondary">This document has no layers.</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto py-1">
          {[...document.elements].reverse().map((node) => (
            <LayerRow
              key={node.id}
              node={node}
              depth={0}
              selected={selected}
              expanded={expanded}
              onToggleExpand={toggleExpand}
            />
          ))}
        </ul>
      )}
    </aside>
  );
}
