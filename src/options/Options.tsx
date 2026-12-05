import { useState } from 'react';
import type { RendererKind } from '../game/types';
import { supportsWebGL2 } from '../wheel/renderers/webglSupport';
import './options.css';

interface OptionsProps {
  renderer: RendererKind;
  disabled: boolean;
  debugHideWheel: boolean;
  debugParticles: boolean;
  onRendererChange: (value: RendererKind) => void;
  onDebugHideWheelChange: (value: boolean) => void;
  onDebugParticlesChange: (value: boolean) => void;
}

/** Сворачиваемые опции сцены: выбор рендерера и отладочные переключатели. */
export default function Options({
  renderer,
  disabled,
  debugHideWheel,
  debugParticles,
  onRendererChange,
  onDebugHideWheelChange,
  onDebugParticlesChange,
}: OptionsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const webglSupported = supportsWebGL2();

  return (
    <section className={`card options ${isOpen ? 'is-open' : ''}`}>
      <h2 className="card-toggle-heading">
        <button
          type="button"
          className="card-toggle"
          aria-expanded={isOpen}
          aria-controls="options-panel"
          onClick={() => setIsOpen((open) => !open)}
        >
          <span>Опции</span>
          <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
        </button>
      </h2>

      <div id="options-panel" className="options-body" hidden={!isOpen}>
        <div className="option-row">
          <label className="option-label" htmlFor="renderer-select">
            Рендер
          </label>
          <select
            id="renderer-select"
            className="option-select"
            value={renderer}
            onChange={(e) => onRendererChange(e.target.value as RendererKind)}
            disabled={disabled || !webglSupported}
          >
            <option value="canvas2d">Canvas 2D</option>
            <option value="webgl2" disabled={!webglSupported}>
              WebGL2
            </option>
          </select>
        </div>

        {renderer === 'webgl2' && (
          <>
            <label className="option-check">
              <input
                type="checkbox"
                checked={debugHideWheel}
                onChange={(e) => onDebugHideWheelChange(e.target.checked)}
              />
              Скрыть колесо (отладка)
            </label>
            <label className="option-check">
              <input
                type="checkbox"
                checked={debugParticles}
                onChange={(e) => onDebugParticlesChange(e.target.checked)}
              />
              Постоянные искры (отладка)
            </label>
          </>
        )}
      </div>
    </section>
  );
}
