import { useRef, useState, type KeyboardEvent } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { AlertCircle, ArrowUpDown, CheckCircle2, Columns, Plus, Trash2 } from 'lucide-react';
import { usePlotLabStore } from '../../app/store';
import { MAX_COLS, MAX_HEADER_CHARS, MAX_ROWS } from '../../domain/limits';
import { formatExclusionReason, parseNumericCell } from '../../domain/parsing';

export function DataTable() {
  const project = usePlotLabStore((s) => s.project);
  const derived = usePlotLabStore((s) => s.derived);
  const activeTableId = usePlotLabStore((s) => s.activeTableId);
  const setActiveTableId = usePlotLabStore((s) => s.setActiveTableId);
  const activeSeriesId = usePlotLabStore((s) => s.activeSeriesId);
  const commitProjectChange = usePlotLabStore((s) => s.commitProjectChange);
  const showToast = usePlotLabStore((s) => s.showToast);

  const table = project.tables.find((t) => t.id === activeTableId) ?? project.tables[0];
  const series =
    project.series.find((s) => s.id === activeSeriesId && s.tableId === table?.id) ??
    project.series.find((s) => s.tableId === table?.id) ??
    project.series[0];

  const validation = series ? derived.validations.get(series.id) : undefined;
  const usedByRow = new Set(validation?.points.map((p) => p.sourceRow) ?? []);
  const excludedByRow = new Map(validation?.excluded.map((ex) => [ex.sourceRow, ex]) ?? []);

  const [editingCell, setEditingCell] = useState<{ r: number; c: number; draft: string } | null>(
    null,
  );
  const [editingHeader, setEditingHeader] = useState<{ c: number; draft: string } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef<Map<string, HTMLElement>>(new Map());
  const skipBlurCommitRef = useRef(false);

  const rowCount = table?.rows.length ?? 0;
  const virtualize = rowCount > 1000;

  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 34,
    overscan: 12,
    enabled: virtualize,
  });

  if (!table) {
    return <div className="p-3 text-xs text-[var(--text-muted)]">No data tables in project.</div>;
  }

  const commitCellEdit = (r: number, c: number, rawDraft: string) => {
    const nextVal = rawDraft === '' ? null : rawDraft;
    const prevVal = table.rows[r]?.[c] ?? null;
    const prevStr = prevVal === null ? '' : String(prevVal);
    if (prevStr === rawDraft) {
      setEditingCell(null);
      return;
    }
    commitProjectChange((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => {
        if (t.id !== table.id) return t;
        const nextRows = t.rows.map((row, idx) => {
          if (idx !== r) return row;
          const copy = [...row];
          copy[c] = nextVal;
          return copy;
        });
        return { ...t, rows: nextRows };
      }),
    }));
    setEditingCell(null);
  };

  const commitHeaderEdit = (c: number, rawDraft: string) => {
    const trimmed = (rawDraft.trim() || `Column ${c + 1}`).slice(0, MAX_HEADER_CHARS);
    if (table.headers[c] === trimmed) {
      setEditingHeader(null);
      return;
    }
    commitProjectChange((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => {
        if (t.id !== table.id) return t;
        const nextHeaders = [...t.headers];
        nextHeaders[c] = trimmed;
        return { ...t, headers: nextHeaders };
      }),
    }));
    setEditingHeader(null);
  };

  const handleAddRow = () => {
    if (table.rows.length >= MAX_ROWS) {
      showToast('warning', `Table reached maximum ${MAX_ROWS.toLocaleString()} rows.`);
      return;
    }
    commitProjectChange((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === table.id
          ? {
              ...t,
              rows: [...t.rows, Array.from({ length: t.headers.length }, () => null)],
              rowNumbers: t.rowNumbers
                ? [...t.rowNumbers, Math.max(0, ...t.rowNumbers) + 1]
                : undefined,
            }
          : t,
      ),
    }));
  };

  const handleDeleteRow = (rIdx: number) => {
    commitProjectChange((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === table.id
          ? {
              ...t,
              rows: t.rows.filter((_, idx) => idx !== rIdx),
              rowNumbers: t.rowNumbers ? t.rowNumbers.filter((_, idx) => idx !== rIdx) : undefined,
            }
          : t,
      ),
    }));
  };

  const handleAppendColumn = () => {
    if (table.headers.length >= MAX_COLS) {
      showToast('warning', `Table reached maximum ${MAX_COLS} columns.`);
      return;
    }
    commitProjectChange((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === table.id
          ? {
              ...t,
              headers: [...t.headers, `Column ${t.headers.length + 1}`],
              rows: t.rows.map((r) => [...r, null]),
            }
          : t,
      ),
    }));
  };

  const handleSortByX = () => {
    const xCol = series?.xColumn ?? 0;
    const decSep = table.source.decimalSeparator;
    commitProjectChange((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => {
        if (t.id !== table.id) return t;
        const baseStart = t.source.headerRowIndex !== null ? t.source.headerRowIndex + 2 : 1;
        const indexed = t.rows.map((row, i) => ({
          row,
          rowNumber: t.rowNumbers?.[i] ?? (baseStart + i),
        }));
        indexed.sort((a, b) => {
          const pa = parseNumericCell(a.row[xCol], decSep);
          const pb = parseNumericCell(b.row[xCol], decSep);
          if (pa.ok && pb.ok) return pa.value - pb.value;
          if (pa.ok) return -1;
          if (pb.ok) return 1;
          return 0;
        });
        return {
          ...t,
          rows: indexed.map((item) => item.row),
          rowNumbers: indexed.map((item) => item.rowNumber),
        };
      }),
    }));
    showToast('info', 'Sorted table by X (undoable; line mode connects points in row order).');
  };

  const focusGridCell = (r: number, c: number) => {
    const el = cellRefs.current.get(`${r}:${c}`);
    el?.focus();
  };

  const handleCellKeyDown = (e: KeyboardEvent<HTMLElement>, r: number, c: number) => {
    if (editingCell && editingCell.r === r && editingCell.c === c) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusGridCell(r, Math.min(table.headers.length - 1, c + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusGridCell(r, Math.max(0, c - 1));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusGridCell(Math.min(table.rows.length - 1, r + 1), c);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusGridCell(Math.max(0, r - 1), c);
    } else if (e.key === 'F2') {
      e.preventDefault();
      const raw = table.rows[r]?.[c];
      setEditingCell({ r, c, draft: raw === null || raw === undefined ? '' : String(raw) });
    }
  };

  const rowIndicesToRender = virtualize
    ? rowVirtualizer.getVirtualItems().map((v) => v.index)
    : table.rows.map((_, i) => i);

  const paddingTop = virtualize && rowVirtualizer.getVirtualItems().length > 0
    ? rowVirtualizer.getVirtualItems()[0]!.start
    : 0;
  const paddingBottom = virtualize && rowVirtualizer.getVirtualItems().length > 0
    ? rowVirtualizer.getTotalSize() - rowVirtualizer.getVirtualItems()[rowVirtualizer.getVirtualItems().length - 1]!.end
    : 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {project.tables.length > 1 && (
            <select
              aria-label="Select table"
              value={table.id}
              onChange={(e) => setActiveTableId(e.target.value)}
              className="min-h-[34px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2 text-xs"
            >
              {project.tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            data-testid="table-add-row-btn"
            onClick={handleAddRow}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium hover:border-[var(--accent)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add row
          </button>
          <button
            type="button"
            data-testid="table-add-col-btn"
            onClick={handleAppendColumn}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium hover:border-[var(--accent)]"
          >
            <Columns className="h-3.5 w-3.5" aria-hidden="true" />
            Add column
          </button>
          <button
            type="button"
            data-testid="table-sort-x-btn"
            onClick={handleSortByX}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium hover:border-[var(--accent)]"
          >
            <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
            Sort by X
          </button>
        </div>

        <span className="text-[11px] text-[var(--text-muted)]">
          Arrow keys navigate; Enter/F2 edits cell; click header to rename.
        </span>
      </div>

      <div
        ref={scrollContainerRef}
        className="max-h-44 overflow-auto rounded-lg border border-[var(--border-subtle)]"
      >
        <table role="grid" aria-label={table.name} className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-[var(--bg-surface-2)]">
            <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <th scope="col" className="px-2 py-1.5 font-semibold">#</th>
              {table.headers.map((h, cIdx) => (
                <th key={cIdx} scope="col" className="px-2 py-1.5 font-semibold">
                  {editingHeader && editingHeader.c === cIdx ? (
                    <input
                      type="text"
                      autoFocus
                      maxLength={MAX_HEADER_CHARS}
                      aria-label={`Rename column ${h}`}
                      value={editingHeader.draft}
                      onChange={(e) => setEditingHeader({ c: cIdx, draft: e.target.value })}
                      onBlur={() => commitHeaderEdit(cIdx, editingHeader.draft)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitHeaderEdit(cIdx, editingHeader.draft);
                        if (e.key === 'Escape') setEditingHeader(null);
                      }}
                      className="w-28 rounded border border-[var(--accent)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs text-[var(--text-primary)]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingHeader({ c: cIdx, draft: h })}
                      title="Click to rename column"
                      className="text-left font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                    >
                      {h}
                    </button>
                  )}
                </th>
              ))}
              <th scope="col" className="px-2 py-1.5 font-semibold">Status</th>
              <th scope="col" className="px-2 py-1.5 font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {paddingTop > 0 && (
              <tr>
                <td colSpan={table.headers.length + 3} style={{ height: paddingTop }} />
              </tr>
            )}
            {rowIndicesToRender.map((rIdx) => {
              const row = table.rows[rIdx] ?? [];
              const isUsed = usedByRow.has(rIdx);
              const excl = excludedByRow.get(rIdx);
              return (
                <tr key={rIdx} className="border-b border-[var(--border-subtle)]/50">
                  <td className="font-mono-tabular px-2 py-1 text-[var(--text-muted)]">{rIdx + 1}</td>
                  {table.headers.map((_, cIdx) => {
                    const isEditing = editingCell?.r === rIdx && editingCell?.c === cIdx;
                    const rawVal = row[cIdx];
                    const displayStr = rawVal === null || rawVal === undefined ? '' : String(rawVal);
                    const parsedCell = parseNumericCell(rawVal, table.source.decimalSeparator);
                    const parsedHint =
                      parsedCell.ok && displayStr !== String(parsedCell.value)
                        ? ` → ${parsedCell.value}`
                        : '';

                    return (
                      <td
                        key={cIdx}
                        role="gridcell"
                        className="font-mono-tabular min-w-[76px] px-2 py-1"
                      >
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            aria-label={`Row ${rIdx + 1} ${table.headers[cIdx]}`}
                            data-testid={`cell-input-${rIdx}-${cIdx}`}
                            value={editingCell.draft}
                            onChange={(e) =>
                              setEditingCell({ r: rIdx, c: cIdx, draft: e.target.value })
                            }
                            onBlur={() => {
                              if (skipBlurCommitRef.current) {
                                skipBlurCommitRef.current = false;
                                return;
                              }
                              commitCellEdit(rIdx, cIdx, editingCell.draft);
                            }}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') {
                                skipBlurCommitRef.current = true;
                                commitCellEdit(rIdx, cIdx, editingCell.draft);
                                window.requestAnimationFrame(() => focusGridCell(rIdx, cIdx));
                              } else if (e.key === 'Escape') {
                                skipBlurCommitRef.current = true;
                                setEditingCell(null);
                                window.requestAnimationFrame(() => focusGridCell(rIdx, cIdx));
                              }
                            }}
                            className="w-24 rounded border border-[var(--accent)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs"
                          />
                        ) : (
                          <button
                            ref={(el) => {
                              const key = `${rIdx}:${cIdx}`;
                              if (el) cellRefs.current.set(key, el);
                              else cellRefs.current.delete(key);
                            }}
                            type="button"
                            tabIndex={rIdx === 0 && cIdx === 0 ? 0 : -1}
                            data-testid={`cell-${rIdx}-${cIdx}`}
                            aria-label={`Row ${rIdx + 1} ${table.headers[cIdx]}: ${displayStr || 'empty'}`}
                            onKeyDown={(e) => handleCellKeyDown(e, rIdx, cIdx)}
                            onClick={() => {
                              skipBlurCommitRef.current = false;
                              setEditingCell({ r: rIdx, c: cIdx, draft: displayStr });
                            }}
                            className="block w-full min-h-[24px] rounded px-1 text-left focus:bg-[var(--bg-surface-2)]"
                          >
                            <span>{displayStr || <span className="text-[var(--text-muted)]">∅</span>}</span>
                            {parsedHint && (
                              <span className="ml-1 text-[10px] text-[var(--text-muted)]">
                                {parsedHint}
                              </span>
                            )}
                          </button>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-2 py-1">
                    {isUsed ? (
                      <span className="inline-flex items-center gap-1 text-[var(--status-success)]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Valid
                      </span>
                    ) : excl ? (
                      <span className="inline-flex items-center gap-1 text-[var(--status-warning)]">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Excluded ({excl.origin}): {formatExclusionReason(excl.reason)}
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
                  </td>
                  <td className="px-2 py-1">
                    <button
                      type="button"
                      aria-label={`Delete row ${rIdx + 1}`}
                      onClick={() => handleDeleteRow(rIdx)}
                      className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--status-error)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {paddingBottom > 0 && (
              <tr>
                <td colSpan={table.headers.length + 3} style={{ height: paddingBottom }} />
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
