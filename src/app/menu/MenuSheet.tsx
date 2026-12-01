/**
 * The menu (ticket 06 onwards): every secondary screen, one tap away. Choosing one takes the
 * menu's place, so back returns to the Listening view.
 */
import { Sheet } from '../overlays/Sheet.tsx';
import { useOverlays, type OverlayId } from '../overlays/overlays.ts';
import { InstallHint } from './InstallHint.tsx';
import styles from './MenuSheet.module.css';

interface MenuEntry {
  readonly id: OverlayId;
  readonly label: string;
  readonly hint: string;
}

/** The secondary screens: everything else lives on the Listening view. */
const ENTRIES: readonly MenuEntry[] = [
  { id: 'settings', label: 'Settings', hint: 'How AURA looks and behaves' },
  { id: 'privacy', label: 'Privacy & data', hint: 'What AURA keeps, on this device only' },
];

export function MenuSheet() {
  const { replace } = useOverlays();
  return (
    <Sheet title="Menu">
      <InstallHint />
      <nav aria-label="Screens">
        <ul className={styles.list}>
          {ENTRIES.map((entry) => (
            <li key={entry.id}>
              <button type="button" className={styles.entry} onClick={() => replace(entry.id)}>
                <span className={styles.label}>{entry.label}</span>
                <span className={styles.hint}>{entry.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </Sheet>
  );
}
