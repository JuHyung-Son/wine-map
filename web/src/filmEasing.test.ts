import {expect, it} from 'vitest';
import {DEFAULT_SHOT, filmEasing} from './filming';

const waypoint = {...DEFAULT_SHOT, duration: 0};
const step = 0.00001;
const startSpeed = (ease: (t: number) => number) => ease(step) / step;
const endSpeed = (ease: (t: number) => number) => (1 - ease(1 - step)) / step;

it.each([
  {name: 'ordinary hold', ease: filmEasing(3, DEFAULT_SHOT)},
  {name: 'short unlimited hold', ease: filmEasing(0.25, {...waypoint, unlimited: true})},
  {name: 'last shot without a hold', ease: filmEasing(4, waypoint, false, false)},
])('accelerates and decelerates throughout a move to a $name', ({ease}) => {
  expect(startSpeed(ease)).toBeCloseTo(0, 4);
  expect(endSpeed(ease)).toBeCloseTo(0, 4);
  expect(ease(0.25)).toBeLessThan(0.2);
  expect(ease(0.5)).toBeCloseTo(0.5);
  expect(ease(0.75)).toBeGreaterThan(0.8);
});

it.each([
  {name: 'standalone', ease: filmEasing(3, DEFAULT_SHOT)},
  {name: 'first', ease: filmEasing(3, waypoint)},
  {name: 'middle', ease: filmEasing(3, waypoint, true)},
  {name: 'last', ease: filmEasing(3, DEFAULT_SHOT, true)},
])('advances monotonically from 0 to 1 on the $name move', ({ease}) => {
  expect(ease(0)).toBe(0);
  expect(ease(1)).toBe(1);
  for (let i = 1; i <= 100; i++) {
    expect(ease(i / 100)).toBeGreaterThan(ease((i - 1) / 100));
  }
});

it('starts and ends a chain at rest but matches nonzero speed at both waypoints', () => {
  const first = filmEasing(3, waypoint);
  const middle = filmEasing(3, waypoint, true);
  const last = filmEasing(3, DEFAULT_SHOT, true);
  expect(startSpeed(first)).toBeCloseTo(0, 4);
  expect(endSpeed(first)).toBeCloseTo(startSpeed(middle), 4);
  expect(startSpeed(middle)).toBeCloseTo(1, 4);
  expect(endSpeed(middle)).toBeCloseTo(startSpeed(last), 4);
  expect(endSpeed(last)).toBeCloseTo(0, 4);
});

it.each([
  {name: 'a rotating shot', seconds: 4, settings: {rotate: true}},
  {name: 'a zero-second transition', seconds: 0, settings: {}},
])('keeps progress linear for $name', ({seconds, settings}) => {
  const ease = filmEasing(seconds, {...DEFAULT_SHOT, ...settings});
  for (const t of [0, 0.01, 0.25, 0.75, 0.99, 1]) expect(ease(t)).toBe(t);
});
