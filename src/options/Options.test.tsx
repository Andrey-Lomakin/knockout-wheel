import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Options from './Options';

const support = vi.hoisted(() => ({ webgl2: true }));

vi.mock('../wheel/renderers/webglSupport', () => ({
  supportsWebGL2: () => support.webgl2,
}));

function renderOptions(overrides: Partial<React.ComponentProps<typeof Options>> = {}) {
  const props = {
    renderer: 'canvas2d' as const,
    disabled: false,
    debugHideWheel: false,
    debugParticles: false,
    onRendererChange: vi.fn(),
    onDebugHideWheelChange: vi.fn(),
    onDebugParticlesChange: vi.fn(),
    ...overrides,
  };
  render(<Options {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Опции' }));
  return props;
}

beforeEach(() => {
  support.webgl2 = true;
});

describe('Options — рендерер', () => {
  it('переключает рендерер на WebGL2', () => {
    const props = renderOptions();
    fireEvent.change(screen.getByDisplayValue('Canvas 2D'), {
      target: { value: 'webgl2' },
    });

    expect(props.onRendererChange).toHaveBeenCalledWith('webgl2');
  });

  it('блокирует выбор во время спина', () => {
    renderOptions({ disabled: true });
    expect((screen.getByDisplayValue('Canvas 2D') as HTMLSelectElement).disabled).toBe(true);
  });

  it('делает WebGL2 недоступным, если контекст не создаётся', () => {
    support.webgl2 = false;
    renderOptions();

    const option = screen.getByRole('option', { name: 'WebGL2' }) as HTMLOptionElement;
    expect(option.disabled).toBe(true);
    expect((screen.getByDisplayValue('Canvas 2D') as HTMLSelectElement).disabled).toBe(true);
  });
});

describe('Options — отладка', () => {
  it('показывает переключатель колеса только для WebGL2', () => {
    const props = renderOptions({ renderer: 'webgl2' });
    fireEvent.click(screen.getByLabelText('Скрыть колесо (отладка)'));

    expect(props.onDebugHideWheelChange).toHaveBeenCalledWith(true);
  });

  it('переключает постоянную эмиссию искр', () => {
    const props = renderOptions({ renderer: 'webgl2' });
    fireEvent.click(screen.getByLabelText('Постоянные искры (отладка)'));

    expect(props.onDebugParticlesChange).toHaveBeenCalledWith(true);
  });

  it('не показывает переключатели для Canvas 2D', () => {
    renderOptions({ renderer: 'canvas2d' });
    expect(screen.queryByLabelText('Скрыть колесо (отладка)')).toBeNull();
    expect(screen.queryByLabelText('Постоянные искры (отладка)')).toBeNull();
  });
});
