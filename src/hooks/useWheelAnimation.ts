import { useCallback, useEffect, useRef } from 'react';
import type { WheelParticipant } from '../game/types';
import useLatest from './useLatest';
import { buildSegments, computeTargetRotation, pickWeightedIndex, spinEase } from '../wheel/wheelModel';

interface UseWheelAnimationParams {
  /** Актуальный состав колеса. */
  participants: WheelParticipant[];
  /** Длительность спина (сек). */
  durationSec: number;
  /** Идёт ли спин прямо сейчас. */
  spinning: boolean;
  onSpinStart: () => void;
  onSpinEnd: (p: WheelParticipant) => { respinDurationSec: number; respinDelayMs?: number } | void;
  /** Вызывается, когда начался спин (например, показать мем). */
  onMemeStart?: () => void;
  /** Вызывается, когда спин закончился (убрать мем). */
  onMemeEnd?: () => void;
}

type RotationListener = (rotation: number) => void;

/**
 * Управляет анимацией спина колеса на requestAnimationFrame.
 * Угол живёт в ref и рассылается подписчикам, поэтому кадры не вызывают React-рендер.
 * Параметры читаются через `useLatest`, чтобы колбэки не замыкали устаревшие значения.
 */
export function useWheelAnimation(params: UseWheelAnimationParams) {
  const paramsRef = useLatest(params);
  const rotationRef = useRef(0);
  const animRef = useRef(0);
  const respinTimerRef = useRef<number>(0);
  const listenersRef = useRef(new Set<RotationListener>());

  const getRotation = useCallback(() => rotationRef.current, []);

  /** Подписка на кадры анимации; возвращает функцию отписки. */
  const subscribe = useCallback((listener: RotationListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const emit = useCallback((value: number) => {
    rotationRef.current = value;
    for (const listener of listenersRef.current) listener(value);
  }, []);

  const runSpin = useCallback((options: { durationSec?: number; ignoreSpinning?: boolean } = {}) => {
    const { participants, spinning, onSpinStart, onSpinEnd, onMemeStart, onMemeEnd } = paramsRef();
    const durationSec = options.durationSec ?? paramsRef().durationSec;

    if ((spinning && !options.ignoreSpinning) || participants.length === 0) return;

    // Состав фиксируется на старте: победитель и целевой угол считаются по нему же,
    // иначе указатель и объявленный выбывший могли бы разойтись.
    const list = participants;
    const index = pickWeightedIndex(list);
    const segments = buildSegments(list);
    const segment = segments[index];
    const target = computeTargetRotation(rotationRef.current, segment, durationSec);
    const duration = durationSec * 1000;
    const startTime = performance.now();
    const from = rotationRef.current;

    onSpinStart();
    onMemeStart?.();

    cancelAnimationFrame(animRef.current);
    const animate = (now: number) => {
      const t = Math.min((now - startTime) / duration, 1);
      const eased = spinEase(t);
      const value = from + (target - from) * eased;
      emit(value);

      if (t < 1) {
        animRef.current = requestAnimationFrame(animate);
      } else {
        emit(target);
        onMemeEnd?.();
        const winner = list[index];
        const action = winner ? onSpinEnd(winner) : undefined;
        if (action) {
          respinTimerRef.current = window.setTimeout(() => {
            runSpin({ durationSec: action.respinDurationSec, ignoreSpinning: true });
          }, action.respinDelayMs ?? 0);
        }
      }
    };
    animRef.current = requestAnimationFrame(animate);
  }, [paramsRef, emit]);

  // Отменяем анимацию и отложенный респин при размонтировании.
  useEffect(() => () => {
    cancelAnimationFrame(animRef.current);
    window.clearTimeout(respinTimerRef.current);
  }, []);

  const cancelPendingRespin = useCallback(() => {
    window.clearTimeout(respinTimerRef.current);
  }, []);

  return { getRotation, subscribe, runSpin, cancelPendingRespin };
}
