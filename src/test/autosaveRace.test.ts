import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadWorkspaceResult, WriteWorkspaceResult } from '../features/projects/storage';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const storageMocks = vi.hoisted(() => ({
  loadWorkspaceKey: vi.fn<(key: 'current' | 'previous') => Promise<LoadWorkspaceResult>>(),
  saveWorkspaceKey: vi.fn<(key: 'current' | 'previous', project: unknown) => Promise<WriteWorkspaceResult>>(),
  hasPreviousWorkspace: vi.fn<() => Promise<boolean>>(),
  clearStoredWorkspaces: vi.fn<() => Promise<WriteWorkspaceResult>>(),
  deleteCurrentWorkspaceOnly: vi.fn<() => Promise<WriteWorkspaceResult>>(),
  requestPersistentStorage: vi.fn<() => Promise<boolean>>(),
}));

vi.mock('../features/projects/storage', () => storageMocks);

import { __resetStoreForTests, usePlotLabStore } from '../app/store';

describe('Autosave & Workspace Replacement State Machine Regression Tests', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    storageMocks.hasPreviousWorkspace.mockResolvedValue(false);
    storageMocks.loadWorkspaceKey.mockResolvedValue({ kind: 'empty' });
    storageMocks.saveWorkspaceKey.mockResolvedValue({
      ok: true,
      savedAt: '2026-12-03T12:00:00.000Z',
    });
    storageMocks.clearStoredWorkspaces.mockResolvedValue({
      ok: true,
      savedAt: '2026-12-03T12:00:00.000Z',
    });
    storageMocks.deleteCurrentWorkspaceOnly.mockResolvedValue({
      ok: true,
      savedAt: '2026-12-03T12:00:00.000Z',
    });
    storageMocks.requestPersistentStorage.mockResolvedValue(false);
    __resetStoreForTests();
  });

  afterEach(() => {
    __resetStoreForTests();
    vi.useRealTimers();
  });

  it('synchronously marks autosaveStatus="saving" on startBlank() before async snapshot completes and writes previous before current', async () => {
    await usePlotLabStore.getState().initializeApp();
    usePlotLabStore.getState().commitProjectChange((prev) => ({
      ...prev,
      chart: { ...prev.chart, title: 'Valid Backup Before Corruption' },
    }));
    await usePlotLabStore.getState().flushAutosaveNow();
    expect(usePlotLabStore.getState().autosaveStatus).toBe('saved');

    storageMocks.saveWorkspaceKey.mockClear();
    const prevWrite = createDeferred<WriteWorkspaceResult>();
    const curWrite = createDeferred<WriteWorkspaceResult>();
    const callOrder: Array<'current' | 'previous'> = [];

    storageMocks.saveWorkspaceKey.mockImplementation((key) => {
      callOrder.push(key);
      return key === 'previous' ? prevWrite.promise : curWrite.promise;
    });

    const blankPromise = usePlotLabStore.getState().startBlank();

    // Immediately after click/call — before `previous` write resolves — status MUST already be 'saving'
    expect(usePlotLabStore.getState().autosaveStatus).toBe('saving');

    await vi.waitFor(() => {
      expect(callOrder).toEqual(['previous']);
    });
    expect(usePlotLabStore.getState().autosaveStatus).toBe('saving');

    prevWrite.resolve({ ok: true, savedAt: '2026-12-03T12:00:01.000Z' });
    await vi.waitFor(() => {
      expect(callOrder).toEqual(['previous', 'current']);
    });
    expect(usePlotLabStore.getState().autosaveStatus).toBe('saving');

    curWrite.resolve({ ok: true, savedAt: '2026-12-03T12:00:02.000Z' });
    await blankPromise;

    expect(usePlotLabStore.getState().autosaveStatus).toBe('saved');
    expect(usePlotLabStore.getState().project.chart.title).toBe('Experimental measurement');
  });

  it('keeps autosaveStatus="saving" when a newer commit happens while flushAutosaveNow() is in flight', async () => {
    await usePlotLabStore.getState().initializeApp();

    const firstWrite = createDeferred<WriteWorkspaceResult>();
    storageMocks.saveWorkspaceKey.mockImplementationOnce(() => firstWrite.promise);

    usePlotLabStore.getState().commitProjectChange((prev) => ({
      ...prev,
      chart: { ...prev.chart, title: 'Edit A' },
    }));
    const flushPromise = usePlotLabStore.getState().flushAutosaveNow();

    // New edit arrives while 'Edit A' is being written to IndexedDB
    usePlotLabStore.getState().commitProjectChange((prev) => ({
      ...prev,
      chart: { ...prev.chart, title: 'Edit B' },
    }));

    firstWrite.resolve({ ok: true, savedAt: '2026-12-03T12:00:03.000Z' });
    await flushPromise;

    // Must NOT falsely flip to 'saved' because 'Edit B' is still unsaved
    expect(usePlotLabStore.getState().autosaveStatus).toBe('saving');

    storageMocks.saveWorkspaceKey.mockResolvedValueOnce({
      ok: true,
      savedAt: '2026-12-03T12:00:04.000Z',
    });
    await vi.advanceTimersByTimeAsync(1100);
    expect(usePlotLabStore.getState().autosaveStatus).toBe('saved');
    expect(usePlotLabStore.getState().project.chart.title).toBe('Edit B');
  });

  it('cancels pending debounce timers during clearAllAutosaveData() so stale edits never re-populate storage', async () => {
    await usePlotLabStore.getState().initializeApp();

    usePlotLabStore.getState().commitProjectChange((prev) => ({
      ...prev,
      chart: { ...prev.chart, title: 'Should Be Cancelled Before Debounce' },
    }));
    expect(usePlotLabStore.getState().autosaveStatus).toBe('saving');

    storageMocks.saveWorkspaceKey.mockClear();
    await usePlotLabStore.getState().clearAllAutosaveData();

    await vi.advanceTimersByTimeAsync(2000);
    expect(storageMocks.saveWorkspaceKey).not.toHaveBeenCalled();
    expect(usePlotLabStore.getState().autosaveStatus).toBe('idle');
  });

  it('keeps initializeApp() idempotent and prevents overwrite when corrupt autosave is active', async () => {
    storageMocks.loadWorkspaceKey.mockResolvedValue({
      kind: 'corrupt',
      rawText: '{corrupt-autosave',
      savedAt: null,
      message: 'Malformed JSON',
    });

    await Promise.all([
      usePlotLabStore.getState().initializeApp(),
      usePlotLabStore.getState().initializeApp(),
    ]);

    expect(storageMocks.loadWorkspaceKey).toHaveBeenCalledTimes(1);
    expect(usePlotLabStore.getState().corruptAutosave?.rawText).toBe('{corrupt-autosave');
    expect(usePlotLabStore.getState().initialized).toBe(true);
    expect(usePlotLabStore.getState().autosaveStatus).toBe('idle');

    storageMocks.saveWorkspaceKey.mockClear();
    await usePlotLabStore.getState().flushAutosaveNow();
    await usePlotLabStore.getState().startBlank();
    expect(storageMocks.saveWorkspaceKey).not.toHaveBeenCalled();
    expect(usePlotLabStore.getState().corruptAutosave?.rawText).toBe('{corrupt-autosave');
  });
});
