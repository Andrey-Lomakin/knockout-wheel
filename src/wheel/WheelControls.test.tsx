import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WheelControls from './WheelControls';

function renderControls(overrides: Partial<React.ComponentProps<typeof WheelControls>> = {}) {
  const props = {
    spinDuration: 5,
    autoSpin: false,
    disabled: false,
    onChange: vi.fn(),
    onAutoChange: vi.fn(),
    ...overrides,
  };
  render(<WheelControls {...props} />);
  return props;
}

describe('WheelControls', () => {
  it('меняет длительность вращения', () => {
    const props = renderControls();
    fireEvent.change(screen.getByDisplayValue('5 сек'), { target: { value: '10' } });

    expect(props.onChange).toHaveBeenCalledWith(10);
  });

  it('переключает автоматическую прокрутку', () => {
    const props = renderControls();
    fireEvent.click(screen.getByLabelText('Автоматическая прокрутка'));

    expect(props.onAutoChange).toHaveBeenCalledTimes(1);
  });

  it('блокирует длительность во время спина', () => {
    renderControls({ disabled: true });
    expect((screen.getByDisplayValue('5 сек') as HTMLSelectElement).disabled).toBe(true);
  });
});
