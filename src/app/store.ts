import { create } from 'zustand';
import { APP_NAME, PROJECT_FILE_EXTENSION } from '../config/brand';
import {
  createBlankProject,
  EXAMPLE_REGISTRY,
  LAB_PAPER_PALETTE,
  MODERN_DARK_PALETTE,
  PRESENTATION_PALETTE,
  SERIES_MARKERS,
  type ExampleId,
} from '../domain/examples';
import { MAX_SERIES, MAX_UNDO_STEPS } from '../domain/limits';
import { computeSeriesFit, type FitResult } from '../domain/numerics';
import type { ChartTheme, DataTable, PlotLabProject, SeriesConfig } from '../domain/project';
import {
  checkProjectPointLimit,
  validateLogAxisCompatibility,
  validateSeriesData,
  type ProjectPointLimitStatus,
  type SeriesValidationResult,
} from '../domain/validation';
import {
  clearStoredWorkspaces,
  deleteCurrentWorkspaceOnly,
  hasPreviousWorkspace,
  loadWorkspaceKey,
  requestPersistentStorage,
  saveWorkspaceKey,
} from '../features/projects/storage';

export type UiTheme = 'dark' | 'light';
export type PanelTab = 'plot' | 'data' | 'series' | 'fit' | 'style';
export type ModalKind =
  | null
  | 'import'
  | 'export'
  | 'about'
  | 'privacy'
  | 'help'
  | 'license'
  | 'clear-data'
  | 'snapshot-warning';

export interface DerivedAnalysis {
  validations: Map<string, SeriesValidationResult>;
  fits: Map<string, FitResult>;
  pointLimit: ProjectPointLimitStatus;
}

export function computeDerived(project: PlotLabProject): DerivedAnalysis {
  const tableMap = new Map(project.tables.map((t) => [t.id, t]));
  const validations = new Map<string, SeriesValidationResult>();
  const fits = new Map<string, FitResult>();

  for (const s of project.series) {
    validations.set(s.id, validateSeriesData(s, tableMap.get(s.tableId)));
  }

  const pointLimit = checkProjectPointLimit(project, validations);

  for (const s of project.series) {
    const val = validations.get(s.id)!;
    if (pointLimit.exceedsLimit) {
      fits.set(s.id, {
        ok: false,
        kind: s.fit.kind,
        reason: s.fit.kind === 'none' ? 'none-selected' : 'point-limit-exceeded',
        n: val.points.length,
        distinctX: 0,
        message: `Regression skipped: ${pointLimit.totalUsedPoints.toLocaleString()} plotted points exceed the ${pointLimit.limit.toLocaleString()}-point limit.`,
      });
    } else {
      fits.set(s.id, computeSeriesFit(val.points, s.fit.kind));
    }
  }

  return { validations, fits, pointLimit };
}

function enforceLogAxisValidity(
  project: PlotLabProject,
  derived: DerivedAnalysis,
): { project: PlotLabProject; derived: DerivedAnalysis; revertedAxes: Array<'X' | 'Y'> } {
  const revertedAxes: Array<'X' | 'Y'> = [];
  let nextChart = project.chart;

  if (project.chart.x.scale === 'log') {
    const xCheck = validateLogAxisCompatibility(project, derived.validations, 'x');
    if (!xCheck.allowed) {
      revertedAxes.push('X');
      nextChart = { ...nextChart, x: { ...nextChart.x, scale: 'linear' } };
    }
  }
  if (project.chart.y.scale === 'log') {
    const yCheck = validateLogAxisCompatibility(project, derived.validations, 'y');
    if (!yCheck.allowed) {
      revertedAxes.push('Y');
      nextChart = { ...nextChart, y: { ...nextChart.y, scale: 'linear' } };
    }
  }

  if (revertedAxes.length === 0) {
    return { project, derived, revertedAxes };
  }
  const fixedProj: PlotLabProject = { ...project, chart: nextChart };
  return {
    project: fixedProj,
    derived: computeDerived(fixedProj),
    revertedAxes,
  };
}

function getInitialUiTheme(): UiTheme {
  try {
    const saved = localStorage.getItem('plotlab-ui-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'dark';
}

export function applyUiThemeClass(theme: UiTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export interface PendingReplacement {
  label: string;
  buildNext: () => PlotLabProject;
}

export interface ToastNotice {
  id: number;
  kind: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export interface PlotLabStoreState {
  project: PlotLabProject;
  derived: DerivedAnalysis;
  past: PlotLabProject[];
  future: PlotLabProject[];
  hasUserModified: boolean;

  uiTheme: UiTheme;
  activeTab: PanelTab;
  activeSeriesId: string;
  activeTableId: string;
  drawerOpen: boolean;
  modal: ModalKind;

  autosaveStatus: 'idle' | 'saving' | 'saved' | 'error' | 'paused';
  autosavePaused: boolean;
  autosaveError: string | null;
  lastSavedAt: string | null;
  multiTabWarning: string | null;
  restoredNotice: { savedAt: string } | null;
  corruptAutosave: { rawText: string; savedAt: string | null; message: string } | null;
  previousAvailable: boolean;
  pendingReplacement: PendingReplacement | null;
  toast: ToastNotice | null;
  initialized: boolean;

  initializeApp: () => Promise<void>;
  setUiTheme: (theme: UiTheme) => void;
  toggleUiTheme: () => void;
  setActiveTab: (tab: PanelTab) => void;
  setActiveSeriesId: (id: string) => void;
  setActiveTableId: (id: string) => void;
  setDrawerOpen: (open: boolean) => void;
  setModal: (modal: ModalKind) => void;
  showToast: (kind: ToastNotice['kind'], message: string) => void;
  dismissToast: () => void;
  dismissRestoredNotice: () => void;

  commitProjectChange: (
    updater: (prev: PlotLabProject) => PlotLabProject,
    options?: { coalesceKey?: string },
  ) => void;
  clearCoalesceKey: () => void;
  undo: () => void;
  redo: () => void;

  replaceWorkspaceSafely: (label: string, buildNext: () => PlotLabProject, forceEvenIfSnapshotFails?: boolean) => Promise<void>;
  cancelPendingReplacement: () => void;
  confirmPendingReplacement: () => Promise<void>;
  restorePreviousWorkspace: () => Promise<void>;
  loadExample: (id: ExampleId) => Promise<void>;
  startBlank: () => Promise<void>;
  openParsedProject: (proj: PlotLabProject) => Promise<void>;
  clearAllAutosaveData: () => Promise<void>;
  recoverFromCorruptAutosave: (action: 'try-previous' | 'start-fresh') => Promise<void>;

  updateChartRangesFromInteraction: (xRange: [number, number] | null, yRange: [number, number] | null) => void;
  resetChartRanges: () => void;
  applyChartThemePalette: (theme: ChartTheme) => void;
  addSeriesFromTable: (tableId: string) => void;
  removeSeries: (seriesId: string) => void;
  addImportedTableAndSeries: (table: DataTable, series: SeriesConfig) => void;
  flushAutosaveNow: () => Promise<void>;
}

let autosaveTimer: number | null = null;
let initPromise: Promise<void> | null = null;
let toastCounter = 0;
let activeCoalesceKey: string | null = null;

function clearPendingAutosaveTimer(): void {
  if (autosaveTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(autosaveTimer);
  }
  autosaveTimer = null;
}

function scheduleAutosave(get: () => PlotLabStoreState, set: (partial: Partial<PlotLabStoreState>) => void) {
  clearPendingAutosaveTimer();
  if (typeof window === 'undefined') return;
  const st = get();
  if (st.autosavePaused || st.autosaveStatus === 'paused' || st.corruptAutosave !== null) return;
  autosaveTimer = window.setTimeout(() => {
    autosaveTimer = null;
    void get().flushAutosaveNow();
  }, 1000);
  set({ autosaveStatus: 'saving' });
}

const initialProject = EXAMPLE_REGISTRY.calibration.buildProject();
const initialUiTheme = getInitialUiTheme();
applyUiThemeClass(initialUiTheme);

export const usePlotLabStore = create<PlotLabStoreState>((set, get) => ({
  project: initialProject,
  derived: computeDerived(initialProject),
  past: [],
  future: [],
  hasUserModified: false,

  uiTheme: initialUiTheme,
  activeTab: typeof window !== 'undefined' && window.innerWidth < 1024 ? 'plot' : 'fit',
  activeSeriesId: initialProject.series[0]?.id ?? '',
  activeTableId: initialProject.tables[0]?.id ?? '',
  drawerOpen: true,
  modal: null,

  autosaveStatus: 'idle',
  autosavePaused: false,
  autosaveError: null,
  lastSavedAt: null,
  multiTabWarning: null,
  restoredNotice: null,
  corruptAutosave: null,
  previousAvailable: false,
  pendingReplacement: null,
  toast: null,
  initialized: false,

  initializeApp: async () => {
    if (initPromise) {
      return initPromise;
    }

    initPromise = (async () => {
      try {
        // S8 persistent storage request (best-effort)
        void requestPersistentStorage();

        // S3 single-writer Web Lock + BroadcastChannel fallback
        let lockDecision: Promise<void> = Promise.resolve();
        if (
          typeof navigator !== 'undefined' &&
          'locks' in navigator &&
          typeof navigator.locks.request === 'function'
        ) {
          lockDecision = new Promise<void>((resolveDecision) => {
            void navigator.locks.request(
              'plotlab-autosave',
              { ifAvailable: true },
              (lock) =>
                new Promise<void>((releaseLock) => {
                  if (!lock) {
                    clearPendingAutosaveTimer();
                    set({
                      autosavePaused: true,
                      autosaveStatus: 'paused',
                      multiTabWarning: 'Open in another tab — autosave paused here to prevent conflicts.',
                    });
                    resolveDecision();
                    releaseLock();
                    return;
                  }
                  resolveDecision();
                  // Hold lock until tab unloads
                  window.addEventListener('pagehide', () => releaseLock(), { once: true });
                }),
            );
          });
        } else if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('plotlab-tabs');
          ch.postMessage({ type: 'hello' });
          ch.onmessage = (ev) => {
            if (ev.data?.type === 'hello') {
              set({
                multiTabWarning: `Another ${APP_NAME} tab is open; save ${PROJECT_FILE_EXTENSION} to avoid overwriting autosave.`,
              });
            }
          };
        }

        await lockDecision;

        const prevExists = await hasPreviousWorkspace();
        set({ previousAvailable: prevExists });

        const loaded = await loadWorkspaceKey('current');
        if (loaded.kind === 'ok') {
          clearPendingAutosaveTimer();
          set({
            project: loaded.project,
            derived: computeDerived(loaded.project),
            past: [],
            future: [],
            hasUserModified: false,
            activeSeriesId: loaded.project.series[0]?.id ?? '',
            activeTableId: loaded.project.tables[0]?.id ?? '',
            restoredNotice: { savedAt: loaded.savedAt },
            autosaveStatus:
              get().autosavePaused || get().autosaveStatus === 'paused' ? 'paused' : 'saved',
            lastSavedAt: loaded.savedAt,
          });
        } else if (loaded.kind === 'corrupt') {
          clearPendingAutosaveTimer();
          set({
            corruptAutosave: {
              rawText: loaded.rawText,
              savedAt: loaded.savedAt,
              message: loaded.message,
            },
            autosaveStatus:
              get().autosavePaused || get().autosaveStatus === 'paused' ? 'paused' : 'idle',
          });
        } else if (loaded.kind === 'unavailable') {
          set({
            autosaveStatus: 'error',
            autosaveError: loaded.message,
          });
        }
      } finally {
        set({ initialized: true });
      }
    })();

    return initPromise;
  },

  setUiTheme: (theme) => {
    applyUiThemeClass(theme);
    try {
      localStorage.setItem('plotlab-ui-theme', theme);
    } catch {
      // Ignore
    }
    set({ uiTheme: theme });
  },

  toggleUiTheme: () => {
    const next: UiTheme = get().uiTheme === 'dark' ? 'light' : 'dark';
    get().setUiTheme(next);
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
  setActiveSeriesId: (id) => set({ activeSeriesId: id }),
  setActiveTableId: (id) => set({ activeTableId: id }),
  setDrawerOpen: (open) => set({ drawerOpen: open }),
  setModal: (modal) => set({ modal }),

  showToast: (kind, message) => {
    toastCounter += 1;
    set({ toast: { id: toastCounter, kind, message } });
  },
  dismissToast: () => set({ toast: null }),
  dismissRestoredNotice: () => set({ restoredNotice: null }),

  clearCoalesceKey: () => {
    activeCoalesceKey = null;
  },

  commitProjectChange: (updater, options) => {
    const state = get();
    const prev = state.project;
    const rawNext = updater(prev);
    const candidate: PlotLabProject = {
      ...rawNext,
      updatedAt: new Date().toISOString(),
    };
    const { project: next, derived, revertedAxes } = enforceLogAxisValidity(
      candidate,
      computeDerived(candidate),
    );
    const shouldCoalesce =
      Boolean(options?.coalesceKey) &&
      options?.coalesceKey === activeCoalesceKey &&
      state.past.length > 0;
    const nextPast = shouldCoalesce ? state.past : [...state.past, prev];
    if (nextPast.length > MAX_UNDO_STEPS) {
      nextPast.shift();
    }
    activeCoalesceKey = options?.coalesceKey ?? null;

    const activeSeriesExists = next.series.some((s) => s.id === state.activeSeriesId);
    const activeTableExists = next.tables.some((t) => t.id === state.activeTableId);

    set({
      project: next,
      derived,
      past: nextPast,
      future: [],
      hasUserModified: true,
      activeSeriesId: activeSeriesExists ? state.activeSeriesId : (next.series[0]?.id ?? ''),
      activeTableId: activeTableExists ? state.activeTableId : (next.tables[0]?.id ?? ''),
    });

    if (revertedAxes.length > 0) {
      get().showToast(
        'warning',
        `Log ${revertedAxes.join(' & ')} scale reverted to linear because data contains values ≤ 0.`,
      );
    }

    scheduleAutosave(get, set);
  },

  undo: () => {
    activeCoalesceKey = null;
    const state = get();
    if (state.past.length === 0) return;
    const previous = state.past[state.past.length - 1]!;
    const nextPast = state.past.slice(0, -1);
    const nextFuture = [state.project, ...state.future].slice(0, MAX_UNDO_STEPS);
    set({
      project: previous,
      derived: computeDerived(previous),
      past: nextPast,
      future: nextFuture,
      hasUserModified: true,
      activeSeriesId: previous.series.some((s) => s.id === state.activeSeriesId)
        ? state.activeSeriesId
        : (previous.series[0]?.id ?? ''),
      activeTableId: previous.tables.some((t) => t.id === state.activeTableId)
        ? state.activeTableId
        : (previous.tables[0]?.id ?? ''),
    });
    scheduleAutosave(get, set);
  },

  redo: () => {
    activeCoalesceKey = null;
    const state = get();
    if (state.future.length === 0) return;
    const next = state.future[0]!;
    const nextFuture = state.future.slice(1);
    const nextPast = [...state.past, state.project].slice(-MAX_UNDO_STEPS);
    set({
      project: next,
      derived: computeDerived(next),
      past: nextPast,
      future: nextFuture,
      hasUserModified: true,
      activeSeriesId: next.series.some((s) => s.id === state.activeSeriesId)
        ? state.activeSeriesId
        : (next.series[0]?.id ?? ''),
      activeTableId: next.tables.some((t) => t.id === state.activeTableId)
        ? state.activeTableId
        : (next.tables[0]?.id ?? ''),
    });
    scheduleAutosave(get, set);
  },

  replaceWorkspaceSafely: async (label, buildNext, forceEvenIfSnapshotFails = false) => {
    activeCoalesceKey = null;
    clearPendingAutosaveTimer();
    const initial = get();
    if (initial.corruptAutosave !== null) {
      return;
    }
    if (!initial.autosavePaused && initial.autosaveStatus !== 'paused') {
      set({ autosaveStatus: 'saving' });
    }

    if (initPromise) {
      await initPromise;
    }

    const state = get();
    if (state.corruptAutosave !== null) {
      if (!state.autosavePaused && state.autosaveStatus === 'saving') {
        set({ autosaveStatus: 'idle' });
      }
      return;
    }

    if (state.autosavePaused || state.autosaveStatus === 'paused') {
      const nextProj = buildNext();
      state.commitProjectChange(() => nextProj);
      set({
        restoredNotice: null,
        pendingReplacement: null,
        modal: null,
      });
      get().showToast(
        'warning',
        `${label}. Autosave is paused in this tab; use Undo or Save (${PROJECT_FILE_EXTENSION}) to keep changes.`,
      );
      return;
    }

    // Always snapshot latest in-memory project to `previous` BEFORE replacing
    const snap = await saveWorkspaceKey('previous', state.project);
    if (!snap.ok && !forceEvenIfSnapshotFails && state.hasUserModified) {
      set({
        pendingReplacement: { label, buildNext },
        modal: 'snapshot-warning',
        autosaveStatus: 'error',
        autosaveError: snap.reason,
      });
      return;
    }
    if (snap.ok) {
      set({ previousAvailable: true });
    }

    const nextProj = buildNext();
    state.commitProjectChange(() => nextProj);
    set({
      restoredNotice: null,
      pendingReplacement: null,
      modal: null,
    });
    await get().flushAutosaveNow();
    get().showToast('info', `${label}. You can restore your previous workspace or press Undo.`);
  },

  cancelPendingReplacement: () => set({ pendingReplacement: null, modal: null }),

  confirmPendingReplacement: async () => {
    const pending = get().pendingReplacement;
    if (!pending) return;
    await get().replaceWorkspaceSafely(pending.label, pending.buildNext, true);
  },

  restorePreviousWorkspace: async () => {
    activeCoalesceKey = null;
    clearPendingAutosaveTimer();
    const initial = get();
    if (initial.corruptAutosave !== null) {
      return;
    }
    const prevStatus = initial.autosaveStatus;
    if (!initial.autosavePaused && prevStatus !== 'paused') {
      set({ autosaveStatus: 'saving' });
    }

    if (initPromise) {
      await initPromise;
    }

    const state = get();
    if (state.corruptAutosave !== null) {
      if (!state.autosavePaused && state.autosaveStatus === 'saving') {
        set({ autosaveStatus: 'idle' });
      }
      return;
    }

    const res = await loadWorkspaceKey('previous');
    if (res.kind !== 'ok') {
      get().showToast('error', 'No valid previous workspace snapshot is stored.');
      const isPaused = state.autosavePaused || state.autosaveStatus === 'paused';
      set({
        previousAvailable: false,
        autosaveStatus: isPaused
          ? 'paused'
          : prevStatus === 'saving'
            ? 'saving'
            : state.lastSavedAt
              ? 'saved'
              : 'idle',
      });
      if (!isPaused && prevStatus === 'saving') {
        scheduleAutosave(get, set);
      }
      return;
    }
    if (state.autosavePaused || state.autosaveStatus === 'paused') {
      state.commitProjectChange(() => res.project);
      set({ restoredNotice: null });
      get().showToast(
        'info',
        'Restored previous workspace in memory only (autosave is paused in this tab).',
      );
      return;
    }
    const currentInMem = state.project;
    const snap = await saveWorkspaceKey('previous', currentInMem);
    if (!snap.ok) {
      set({ autosaveStatus: 'error', autosaveError: snap.reason });
      get().showToast('error', `Could not back up active workspace before restore: ${snap.reason}`);
      return;
    }
    state.commitProjectChange(() => res.project);
    set({ restoredNotice: null });
    await get().flushAutosaveNow();
    get().showToast('success', 'Restored previous workspace.');
  },

  loadExample: async (id) => {
    const ex = EXAMPLE_REGISTRY[id];
    await get().replaceWorkspaceSafely(`Loaded example "${ex.title}"`, () => ex.buildProject());
  },

  startBlank: async () => {
    await get().replaceWorkspaceSafely('Started blank workspace', () => createBlankProject());
  },

  openParsedProject: async (proj) => {
    await get().replaceWorkspaceSafely(`Opened "${proj.name}"`, () => proj);
  },

  clearAllAutosaveData: async () => {
    activeCoalesceKey = null;
    clearPendingAutosaveTimer();
    const res = await clearStoredWorkspaces();
    clearPendingAutosaveTimer();
    if (!res.ok) {
      set({ autosaveStatus: 'error', autosaveError: res.reason });
      get().showToast('error', `Could not clear browser storage: ${res.reason}`);
      return;
    }
    const fresh = EXAMPLE_REGISTRY.calibration.buildProject();
    set({
      project: fresh,
      derived: computeDerived(fresh),
      past: [],
      future: [],
      hasUserModified: false,
      previousAvailable: false,
      restoredNotice: null,
      lastSavedAt: null,
      autosaveStatus:
        get().autosavePaused || get().autosaveStatus === 'paused' ? 'paused' : 'idle',
      autosaveError: null,
      modal: null,
    });
    get().showToast('info', 'Cleared local autosave storage and reset to starter example.');
  },

  recoverFromCorruptAutosave: async (action) => {
    const isPaused = get().autosavePaused || get().autosaveStatus === 'paused';
    if (action === 'try-previous') {
      const prev = await loadWorkspaceKey('previous');
      if (prev.kind === 'ok') {
        set({
          project: prev.project,
          derived: computeDerived(prev.project),
          corruptAutosave: null,
          activeSeriesId: prev.project.series[0]?.id ?? '',
          activeTableId: prev.project.tables[0]?.id ?? '',
        });
        await get().flushAutosaveNow();
        get().showToast('success', 'Recovered previous valid workspace.');
        return;
      }
      get().showToast('error', 'Previous workspace snapshot is unavailable or invalid.');
      return;
    }

    if (!isPaused) {
      await deleteCurrentWorkspaceOnly();
    }
    const fresh = EXAMPLE_REGISTRY.calibration.buildProject();
    set({
      project: fresh,
      derived: computeDerived(fresh),
      corruptAutosave: null,
      past: [],
      future: [],
      hasUserModified: false,
    });
    await get().flushAutosaveNow();
    get().showToast('info', 'Started fresh workspace.');
  },

  updateChartRangesFromInteraction: (xRange, yRange) => {
    const cur = get().project;
    const xChanged =
      (xRange === null && (cur.chart.x.min !== null || cur.chart.x.max !== null)) ||
      (xRange !== null && (cur.chart.x.min !== xRange[0] || cur.chart.x.max !== xRange[1]));
    const yChanged =
      (yRange === null && (cur.chart.y.min !== null || cur.chart.y.max !== null)) ||
      (yRange !== null && (cur.chart.y.min !== yRange[0] || cur.chart.y.max !== yRange[1]));
    if (!xChanged && !yChanged) return;

    get().commitProjectChange((prev) => ({
      ...prev,
      chart: {
        ...prev.chart,
        x: {
          ...prev.chart.x,
          min: xRange ? xRange[0] : null,
          max: xRange ? xRange[1] : null,
        },
        y: {
          ...prev.chart.y,
          min: yRange ? yRange[0] : null,
          max: yRange ? yRange[1] : null,
        },
      },
    }));
  },

  resetChartRanges: () => {
    get().commitProjectChange((prev) => ({
      ...prev,
      chart: {
        ...prev.chart,
        x: { ...prev.chart.x, min: null, max: null },
        y: { ...prev.chart.y, min: null, max: null },
      },
    }));
  },

  applyChartThemePalette: (theme) => {
    const palette =
      theme === 'modern-dark'
        ? MODERN_DARK_PALETTE
        : theme === 'presentation'
          ? PRESENTATION_PALETTE
          : LAB_PAPER_PALETTE;
    get().commitProjectChange((prev) => ({
      ...prev,
      chart: { ...prev.chart, theme },
      series: prev.series.map((s, idx) => ({
        ...s,
        style: {
          ...s.style,
          color: palette[idx % palette.length]!,
        },
      })),
    }));
  },

  addSeriesFromTable: (tableId) => {
    const state = get();
    if (state.project.series.length >= MAX_SERIES) {
      state.showToast('warning', `Maximum of ${MAX_SERIES} series reached.`);
      return;
    }
    const table = state.project.tables.find((t) => t.id === tableId) ?? state.project.tables[0];
    if (!table) return;
    const idx = state.project.series.length;
    const palette =
      state.project.chart.theme === 'modern-dark'
        ? MODERN_DARK_PALETTE
        : state.project.chart.theme === 'presentation'
          ? PRESENTATION_PALETTE
          : LAB_PAPER_PALETTE;

    const existingIds = new Set(state.project.series.map((s) => s.id));
    let seriesId = `ser-${Date.now()}-${idx + 1}`;
    let suffix = 2;
    while (existingIds.has(seriesId)) {
      seriesId = `ser-${Date.now()}-${idx + 1}-${suffix++}`;
    }

    const newSeries: SeriesConfig = {
      id: seriesId,
      name: `Series ${idx + 1}`,
      tableId: table.id,
      xColumn: 0,
      yColumn: Math.min(1, Math.max(0, table.headers.length - 1)),
      errorBars: { mode: 'none' },
      visible: true,
      style: {
        color: palette[idx % palette.length]!,
        marker: SERIES_MARKERS[idx % SERIES_MARKERS.length]!,
        markerSize: 8,
        showMarkers: true,
        showLine: false,
        lineWidth: 2,
      },
      fit: { kind: 'none', visible: true, showEquationOnChart: false },
    };
    state.commitProjectChange((prev) => ({
      ...prev,
      series: [...prev.series, newSeries],
    }));
    set({ activeSeriesId: newSeries.id });
  },

  removeSeries: (seriesId) => {
    get().commitProjectChange((prev) => ({
      ...prev,
      series: prev.series.filter((s) => s.id !== seriesId),
    }));
  },

  addImportedTableAndSeries: (table, series) => {
    get().commitProjectChange((prev) => ({
      ...prev,
      tables: [...prev.tables, table],
      series: [...prev.series, series],
    }));
    set({ activeTableId: table.id, activeSeriesId: series.id });
  },

  flushAutosaveNow: async () => {
    clearPendingAutosaveTimer();
    if (initPromise) {
      await initPromise;
    }
    const state = get();
    if (state.autosavePaused || state.autosaveStatus === 'paused' || state.corruptAutosave !== null) return;

    const projectToSave = state.project;
    set({ autosaveStatus: 'saving' });

    const res = await saveWorkspaceKey('current', projectToSave);
    const latest = get();
    if (latest.autosavePaused || latest.autosaveStatus === 'paused' || latest.corruptAutosave !== null) {
      return;
    }

    if (res.ok) {
      if (latest.project === projectToSave && autosaveTimer === null) {
        set({
          autosaveStatus: 'saved',
          autosaveError: null,
          lastSavedAt: res.savedAt,
        });
      } else if (autosaveTimer === null) {
        scheduleAutosave(get, set);
      } else {
        set({ autosaveStatus: 'saving' });
      }
    } else {
      set({
        autosaveStatus: 'error',
        autosaveError: res.reason,
      });
    }
  },
}));

export function __resetStoreForTests(): void {
  clearPendingAutosaveTimer();
  initPromise = null;
  activeCoalesceKey = null;
  toastCounter = 0;
  const resetProject = EXAMPLE_REGISTRY.calibration.buildProject();
  usePlotLabStore.setState({
    project: resetProject,
    derived: computeDerived(resetProject),
    past: [],
    future: [],
    hasUserModified: false,
    initialized: false,
    activeTab: 'fit',
    activeSeriesId: resetProject.series[0]?.id ?? '',
    activeTableId: resetProject.tables[0]?.id ?? '',
    drawerOpen: true,
    modal: null,
    autosaveStatus: 'idle',
    autosavePaused: false,
    autosaveError: null,
    lastSavedAt: null,
    multiTabWarning: null,
    restoredNotice: null,
    corruptAutosave: null,
    previousAvailable: false,
    pendingReplacement: null,
    toast: null,
  });
}
