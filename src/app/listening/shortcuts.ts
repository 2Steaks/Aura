/**
 * Desktop keyboard shortcuts (ticket 02): space plays or pauses, the number keys choose a Mode. Neither
 * fires while typing; space also leaves alone any control that handles it itself (a focused
 * button or slider), so it never acts twice.
 */
import { useEffect } from 'react';
import { MODE_IDS, type ModeId } from '../../engine/index.ts';

const TYPING = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';
const OWNS_SPACE = `${TYPING}, button, a[href], summary, [role="button"], [role="radio"], [role="slider"], [role="switch"], [role="checkbox"]`;

interface Shortcuts {
  readonly onToggle: () => void;
  readonly onMode: (mode: ModeId) => void;
}

export function useShortcuts({ onToggle, onMode }: Shortcuts): void {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (event.key === ' ') {
        if (target?.closest(OWNS_SPACE)) return;
        event.preventDefault();
        onToggle();
        return;
      }
      const index = ['1', '2', '3', '4'].indexOf(event.key);
      const mode = MODE_IDS[index];
      if (index < 0 || !mode || target?.closest(TYPING)) return;
      event.preventDefault();
      onMode(mode);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onToggle, onMode]);
}
