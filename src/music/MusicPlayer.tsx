import { useState } from "react";
import { useMusicPlayer } from "./useMusicPlayer";
import YandexPlayerFrame from "./YandexPlayerFrame";
import "./music.css";

/** Карточка «Яндекс Музыка»: форма ввода ссылки или встроенный плеер с кнопкой сброса. */
export default function MusicPlayer() {
  const { link, playerSrc, error, setLink, load, reset } = useMusicPlayer();
  const [expanded, setExpanded] = useState(false);

  return (
    <section className={expanded ? "card music music-expanded" : "card music"}>
      <div className="card-head">
        <h2>Яндекс Музыка</h2>
        {playerSrc && (
          <div className="music-actions">
            <button
              className="music-expand"
              onClick={() => setExpanded((value) => !value)}
              title={expanded ? "Свернуть" : "Развернуть"}
              aria-label={expanded ? "Свернуть" : "Развернуть"}
            >
              {expanded ? "⤡" : "⤢"}
            </button>
            <button
              className="music-close"
              onClick={() => {
                setExpanded(false);
                reset();
              }}
              title="Сбросить"
              aria-label="Сбросить"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {playerSrc ? (
        <YandexPlayerFrame playerSrc={playerSrc} />
      ) : (
        <>
          <div className="music-input">
            <input
              type="text"
              aria-label="Ссылка на трек Яндекс Музыки"
              placeholder="Ссылка на трек: music.yandex.ru/album/…/track/…"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
            />
            <button className="btn" onClick={load}>
              Загрузить
            </button>
          </div>
          {error && (
            <p className="empty">
              Ссылка не распознана. Вставьте трек из Яндекс Музыки.
            </p>
          )}
        </>
      )}
    </section>
  );
}
