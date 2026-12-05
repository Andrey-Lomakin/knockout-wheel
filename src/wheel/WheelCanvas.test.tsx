import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WheelCanvas from './WheelCanvas';

const mocks = vi.hoisted(() => ({
  createWebgl2Renderer: vi.fn(),
  createCanvas2dRenderer: vi.fn(),
}));

vi.mock('./renderers/webgl2Renderer', () => ({
  createWebgl2Renderer: mocks.createWebgl2Renderer,
}));

vi.mock('./renderers/canvas2dRenderer', () => ({
  createCanvas2dRenderer: mocks.createCanvas2dRenderer,
}));

const baseProps = {
  segments: [],
  names: [],
  dimmedIndex: -1,
  renderer: 'webgl2' as const,
  getRotation: () => 0,
  subscribe: () => () => {},
};

beforeEach(() => {
  mocks.createWebgl2Renderer.mockReset();
  mocks.createCanvas2dRenderer.mockReset();
  mocks.createCanvas2dRenderer.mockReturnValue({ draw: vi.fn(), dispose: vi.fn() });
});

describe('WheelCanvas', () => {
  it('при фатальной ошибке WebGL перемонтирует canvas и уходит на Canvas 2D', () => {
    let fatal: (() => void) | undefined;
    const webglRenderer = { draw: vi.fn(), dispose: vi.fn() };
    mocks.createWebgl2Renderer.mockImplementation(
      (_canvas: HTMLCanvasElement, options?: { onFatalError?: () => void }) => {
        fatal = options?.onFatalError;
        return webglRenderer;
      },
    );

    const { container } = render(<WheelCanvas {...baseProps} />);
    const first = container.querySelector('canvas');
    expect(first).not.toBeNull();
    expect(mocks.createWebgl2Renderer).toHaveBeenCalledTimes(1);

    act(() => fatal?.());

    const second = container.querySelector('canvas');
    expect(second).not.toBe(first);
    expect(webglRenderer.dispose).toHaveBeenCalledTimes(1);
    expect(mocks.createCanvas2dRenderer).toHaveBeenCalledTimes(1);
  });

  it('рисует кадр по подписке без смены пропсов', () => {
    let listener: ((rotation: number) => void) | undefined;
    const renderer = { draw: vi.fn(), dispose: vi.fn() };
    mocks.createWebgl2Renderer.mockReturnValue(renderer);
    const subscribe = (next: (rotation: number) => void) => {
      listener = next;
      return () => {};
    };

    render(<WheelCanvas {...baseProps} subscribe={subscribe} />);
    renderer.draw.mockClear();

    act(() => listener?.(1.25));

    expect(renderer.draw).toHaveBeenCalledWith(
      expect.objectContaining({ rotation: 1.25 }),
    );
  });
});
