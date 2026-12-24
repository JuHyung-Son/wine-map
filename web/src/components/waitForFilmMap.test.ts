import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { waitForFilmMap } from './Filming';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** While the sun plays, MapLibre calls itself loaded only right after a frame. */
function playingMap() {
  const handlers = new Map<string, Set<() => void>>();
  let drawn = false;
  const map = {
    on:(event:string, fn:() => void) => { handlers.set(event, (handlers.get(event) ?? new Set()).add(fn)); },
    off:(event:string, fn:() => void) => { handlers.get(event)?.delete(fn); },
    triggerRepaint:() => { setTimeout(() => { drawn = true; for (const fn of [...handlers.get('render') ?? []]) fn(); drawn = false; }, 16); },
    loaded:() => drawn, areTilesLoaded:() => true, isMoving:() => false,
  } as unknown as MLMap;
  return { map, listeners:() => [...handlers.values()].reduce((n, set) => n + set.size, 0) };
}

it('settles while the style animates, but not before the weather is there', async () => {
  const { map, listeners } = playingMap();
  let weather = false, settled = false;
  void waitForFilmMap(map, new AbortController().signal, false, () => weather).then(() => { settled = true; });
  await vi.advanceTimersByTimeAsync(5000);
  expect(settled).toBe(false);
  weather = true;
  await vi.advanceTimersByTimeAsync(500);
  expect(settled).toBe(true);
  expect(listeners()).toBe(0);
});

it('gives up when the weather never arrives', async () => {
  const { map } = playingMap();
  const failed = waitForFilmMap(map, new AbortController().signal, false, () => false).catch((error:Error) => error.message);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(await failed).toBe('map');
});
