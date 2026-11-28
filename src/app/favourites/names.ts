/** How a favourite is named when the listener hasn't named it. */
import type { Favourite } from '../../personalisation/index.ts';
import { MODE_COPY } from '../copy.ts';
import { when } from '../format.ts';

export const suggestedName = (mode: Favourite['mode'], at: number) =>
  `${MODE_COPY[mode].name}, ${when(at)}`;

export const favouriteName = (favourite: Favourite) =>
  favourite.name ?? suggestedName(favourite.mode, favourite.savedAt);
