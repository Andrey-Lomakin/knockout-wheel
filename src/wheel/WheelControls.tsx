import { SPIN_DURATIONS } from '../game/constants';
import type { RendererKind } from '../game/types';
import { supportsWebGL2 } from './renderers/webglSupport';

interface WheelControlsProps {
  spinDuration: number;
  autoSpin: boolean;
  renderer: RendererKind;
  disabled: boolean;
  onChange: (value: number) => void;
  onRendererChange: (value: RendererKind) => void;
  onAutoChange: () => void;
}

/** Панель управления: длительность, рендерер и автоматическая прокрутка. */
export default function WheelControls({
  spinDuration,
  autoSpin,
  renderer,
  disabled,
  onChange,
  onRendererChange,
  onAutoChange,
}: WheelControlsProps) {
  const webglSupported = supportsWebGL2();

  return (
    <div className="controls">
      <label className="control">
        Длительность:
        <select
          className="select"
          value={spinDuration}
          onChange={(e) => onChange(Number(e.target.value))}
          disabled={disabled}
        >
          {SPIN_DURATIONS.map((d) => (
            <option key={d} value={d}>
              {d} сек
            </option>
          ))}
        </select>
      </label>

      <label className="control">
        Рендер:
        <select
          className="select"
          value={renderer}
          onChange={(e) => onRendererChange(e.target.value as RendererKind)}
          disabled={disabled || !webglSupported}
        >
          <option value="canvas2d">Canvas 2D</option>
          <option value="webgl2" disabled={!webglSupported}>
            WebGL2
          </option>
        </select>
      </label>

      <label className="control check">
        <input type="checkbox" checked={autoSpin} onChange={onAutoChange} />
        Автоматическая прокрутка
      </label>
    </div>
  );
}
