import { useEffect } from 'react';
import { usePlotLabStore } from '../app/store';
import { PROJECT_FILE_EXTENSION } from '../config/brand';
import { sanitizeExportFilename } from '../domain/csv';
import { serializeProject } from '../domain/project';

function isEditableTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export function useShortcuts() {
  const undo = usePlotLabStore((s) => s.undo);
  const redo = usePlotLabStore((s) => s.redo);
  const showToast = usePlotLabStore((s) => s.showToast);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        try {
          const project = usePlotLabStore.getState().project;
          const json = serializeProject(project);
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${sanitizeExportFilename(project.name)}${PROJECT_FILE_EXTENSION}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast('success', `Saved ${PROJECT_FILE_EXTENSION} project file.`);
        } catch (err) {
          showToast('error', err instanceof Error ? err.message : 'Save failed.');
        }
        return;
      }

      // Preserve native browser undo/redo inside active text fields
      if (isEditableTextTarget(e.target)) return;

      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, showToast]);
}
