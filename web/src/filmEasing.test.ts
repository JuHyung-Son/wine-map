import {expect, it} from 'vitest';
import {DEFAULT_SHOT, filmEasing} from './filming';

it.each([
  {seconds: 4, duration: 1, unlimited: false},
  {seconds: 0.25, duration: 0, unlimited: true},
])('eases both ends of a $seconds second move into a stationary hold', shot => {
  const ease = filmEasing(shot.seconds, {...DEFAULT_SHOT, duration: shot.duration, unlimited: shot.unlimited});
  expect(ease(0)).toBe(0);
  expect(ease(1)).toBe(1);
  expect(ease(0.01)).toBeLessThan(0.005);
  expect(1 - ease(0.99)).toBeLessThan(0.005);
  expect(ease(0.5)).toBeCloseTo(0.5);
  expect(ease(0.3) - ease(0.2)).toBeCloseTo(ease(0.5) - ease(0.4), 8);
  for (let i = 1; i <= 100; i++) {
    expect(ease(i / 100)).toBeGreaterThan(ease((i - 1) / 100));
  }
});

it.each([
  {name: 'a chained move', seconds: 4, settings: {duration: 0}},
  {name: 'a rotating shot', seconds: 4, settings: {rotate: true}},
  {name: 'a zero-second transition', seconds: 0, settings: {}},
])('keeps progress linear for $name', ({seconds, settings}) => {
  const ease = filmEasing(seconds, {...DEFAULT_SHOT, ...settings});
  for (const t of [0, 0.01, 0.25, 0.75, 0.99, 1]) expect(ease(t)).toBe(t);
});
