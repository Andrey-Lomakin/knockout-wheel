import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WheelParticipant } from '../game/types';
import { useWheelAnimation } from './useWheelAnimation';

function participants(...names: string[]): WheelParticipant[] {
  return names.map((name, i) => ({ id: `p${i}`, name, weight: 1 }));
}

describe('useWheelAnimation', () => {
  let frames: FrameRequestCallback[];
  let now: number;

  beforeEach(() => {
    vi.useFakeTimers();
    frames = [];
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('рассылает кадры подписчикам и фиксирует финальный угол', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const onSpinStart = vi.fn();
    const onSpinEnd = vi.fn();
    const { result } = renderHook(() =>
      useWheelAnimation({
        participants: participants('Аня', 'Боря', 'Витя'),
        durationSec: 1,
        spinning: false,
        onSpinStart,
        onSpinEnd,
      }),
    );

    const rotations: number[] = [];
    const unsubscribe = result.current.subscribe((rotation) => rotations.push(rotation));

    act(() => result.current.runSpin());
    expect(onSpinStart).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(1);

    now = 500;
    act(() => frames[0](now));
    expect(rotations).toHaveLength(1);
    expect(frames).toHaveLength(2);

    now = 1000;
    act(() => frames[1](now));
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
    expect(rotations.at(-1)).toBe(result.current.getRotation());
    expect(result.current.getRotation()).toBeGreaterThan(0);

    unsubscribe();
    const emitted = rotations.length;
    now = 2000;
    expect(frames).toHaveLength(2);
    expect(rotations).toHaveLength(emitted);
  });
});
