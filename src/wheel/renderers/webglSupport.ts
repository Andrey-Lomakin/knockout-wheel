import type { RendererKind } from '../../game/types';

let cachedSupport: boolean | null = null;

/**
 * Однократная проверка WebGL2 на временном canvas. В jsdom `getContext` возвращает
 * `null`, поэтому там всегда `false`.
 */
export function supportsWebGL2(): boolean {
  if (cachedSupport !== null) return cachedSupport;
  if (typeof document === 'undefined') {
    cachedSupport = false;
    return cachedSupport;
  }
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  cachedSupport = !!gl;
  // Освобождаем пробный контекст: браузеры ограничивают их количество.
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return cachedSupport;
}

/** Выбранный рендерер с откатом на Canvas 2D, если WebGL2 недоступен. */
export function resolveRenderer(requested: RendererKind): RendererKind {
  return requested === 'webgl2' && supportsWebGL2() ? 'webgl2' : 'canvas2d';
}
