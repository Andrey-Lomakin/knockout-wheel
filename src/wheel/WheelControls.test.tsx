import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WheelControls from './WheelControls';

const support = vi.hoisted(() => ({ webgl2: true }));

vi.mock('./renderers/webglSupport', () => ({
  supportsWebGL2: () => support.webgl2,
}));

function renderControls(overrides: Partial<React.ComponentProps<typeof WheelControls>> = {}) {
  const props = {
    spinDuration: 5,
    autoSpin: false,
    renderer: 'canvas2d' as const,
    disabled: false,
    onChange: vi.fn(),
    onRendererChange: vi.fn(),
    onAutoChange: vi.fn(),
    ...overrides,
  };
  render(<WheelControls {...props} />);
  return props;
}

beforeEach(() => {
  support.webgl2 = true;
});

describe('WheelControls — рендерер', () => {
  it('переключает рендерер на WebGL2', () => {
    const props = renderControls();
    fireEvent.change(screen.getByDisplayValue('Canvas 2D'), {
      target: { value: 'webgl2' },
    });

    expect(props.onRendererChange).toHaveBeenCalledWith('webgl2');
  });

  it('блокирует выбор во время спина', () => {
    renderControls({ disabled: true });
    expect((screen.getByDisplayValue('Canvas 2D') as HTMLSelectElement).disabled).toBe(true);
  });

  it('делает WebGL2 недоступным, если контекст не создаётся', () => {
    support.webgl2 = false;
    renderControls();

    const option = screen.getByRole('option', { name: 'WebGL2' }) as HTMLOptionElement;
    expect(option.disabled).toBe(true);
    expect((screen.getByDisplayValue('Canvas 2D') as HTMLSelectElement).disabled).toBe(true);
  });
});
