import { useEffect, useRef, type ChangeEvent, type CSSProperties } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { PLAYER } from '../config';
import { useApp } from '../store/app';
import { Disc } from './Disc';
import { Icon } from './icons';
import { usePlayer } from './store';
import './player.css';

const fmt = (s: number) => (Number.isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

function useCurrent() {
  return usePlayer(
    useShallow((s) => {
      const i = s.tracks.findIndex((t) => t.id === s.currentId);
      return { track: i >= 0 ? s.tracks[i] : null, index: i, count: s.tracks.length, playing: s.playing };
    }),
  );
}

/** World mode: sleeve + half-vinyl. Library mode: small bar. The audio element lives in the store. */
export function Player() {
  const mode = useApp((s) => s.mode);
  const ready = usePlayer((s) => s.ready);

  useEffect(() => {
    void usePlayer.getState().init();
    const save = () => usePlayer.getState().persist();
    addEventListener('pagehide', save);
    return () => { removeEventListener('pagehide', save); usePlayer.getState().dispose(); };
  }, []);

  if (!ready) return null;
  return mode === 'library' ? <MiniBar /> : <FullPlayer />;
}

function FullPlayer() {
  const { track, index, count, playing } = useCurrent();
  const { time, duration, volume, busy, message } = usePlayer(
    useShallow((s) => ({ time: s.time, duration: s.duration, volume: s.volume, busy: s.busy, message: s.message })),
  );
  const songs = useRef<HTMLInputElement>(null);
  const cover = useRef<HTMLInputElement>(null);
  const attach = useRef<HTMLInputElement>(null);
  const act = usePlayer.getState;

  const pickSongs = () => songs.current?.click();
  const onSongs = (e: ChangeEvent<HTMLInputElement>) => { void act().addFiles([...(e.target.files ?? [])]); e.target.value = ''; };
  const onCover = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f && track) void act().setCover(track.id, f);
    e.target.value = '';
  };
  const onAttach = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f && track) void act().attachAudio(track.id, f);
    e.target.value = '';
  };
  const toggle = () => (track ? void act().toggle() : pickSongs());
  const label = track ? (playing ? 'Pause' : 'Play') : 'Add songs';
  const pct = duration ? Math.min(100, (time / duration) * 100) : 0;

  return (
    <div className={'vp' + (track ? ' has-track' : '')}>
      <button className="sleeve" onClick={toggle} aria-label={label}>
        {track ? <img src={track.coverUrl} alt="" draggable={false} /> : <span className="sleeve-empty"><Icon name="note" size={34} /></span>}
        <span className="sheen" aria-hidden="true" />
      </button>

      <div className="card">
        <div className="disc-wrap">
          <Disc palette={track?.palette ?? PLAYER.fallbackPalette} seed={track?.id ?? 'empty'} coverUrl={track?.coverUrl ?? null} playing={playing} />
          <span className="disc-sheen" aria-hidden="true" />
        </div>
        <button className="disc-hit" onClick={toggle} aria-label={label} />

        <div className="info">
          {track ? (
            <>
              <div className="t-title" title={track.title}>{track.title}</div>
              <div className="t-artist">
                <span>{message ?? (track.audioMissing ? 'Audio missing' : track.artist)}</span>
                {count > 1 && !message && <span className="t-count">{index + 1}/{count}</span>}
              </div>
            </>
          ) : (
            <>
              <button className="add-big" onClick={pickSongs} disabled={busy}>{busy ? 'Adding…' : 'Add songs'}</button>
              {message && <div className="t-artist">{message}</div>}
            </>
          )}
        </div>

        {track && (
          <>
            <div className="actions">
              {track.audioMissing && (
                <button className="attach-btn" onClick={() => attach.current?.click()}>Attach audio…</button>
              )}
              <button className="pbtn sm" onClick={pickSongs} aria-label="Add songs" title="Add songs"><Icon name="plus" size={15} /></button>
              <button className="pbtn sm" onClick={() => cover.current?.click()} aria-label="Change cover" title="Change cover"><Icon name="image" size={15} /></button>
              <button
                className="pbtn sm"
                aria-label="Remove this song"
                title="Remove this song"
                onClick={() => { if (confirm(`Remove "${track.title}" from the player?`)) void act().remove(track.id); }}
              ><Icon name="trash" size={15} /></button>
            </div>
            <div className="controls">
              <div className="seek-row">
                <span>{fmt(time)}</span>
                <input
                  type="range" className="range seek" min={0} max={duration || 1} step={0.1} value={Math.min(time, duration || 1)}
                  style={{ '--p': `${pct}%` } as CSSProperties}
                  onChange={(e) => act().seek(Number(e.target.value))} aria-label="Seek" disabled={!duration}
                />
                <span>{fmt(duration)}</span>
              </div>
              <div className="btn-row">
                <button className="pbtn" onClick={() => void act().prev()} aria-label="Previous song"><Icon name="prev" /></button>
                <button className="pbtn main" onClick={toggle} aria-label={label}><Icon name={playing ? 'pause' : 'play'} size={20} /></button>
                <button className="pbtn" onClick={() => void act().next()} aria-label="Next song"><Icon name="next" /></button>
                <span className="vol"><Icon name="volume" size={16} />
                  <input
                    type="range" className="range" min={0} max={1} step={0.01} value={volume}
                    style={{ '--p': `${volume * 100}%` } as CSSProperties}
                    onChange={(e) => act().setVolume(Number(e.target.value))} aria-label="Volume"
                  />
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      <input ref={songs} type="file" accept="audio/*" multiple hidden onChange={onSongs} />
      <input ref={cover} type="file" accept="image/*" hidden onChange={onCover} />
      <input ref={attach} type="file" accept="audio/*" hidden onChange={onAttach} />
    </div>
  );
}

function MiniBar() {
  const { track, playing } = useCurrent();
  const toggle = usePlayer((s) => s.toggle);
  if (!track) return null;
  return (
    <div className="vp-mini">
      <button className="mini-cover" onClick={() => void toggle()} aria-label={playing ? 'Pause' : 'Play'}>
        <img src={track.coverUrl} alt="" draggable={false} />
      </button>
      <div className="mini-text">
        <span className="t-title">{track.title}</span>
        <span className="t-artist">{track.audioMissing ? 'Audio missing' : track.artist}</span>
      </div>
      <button className="pbtn main" onClick={() => void toggle()} aria-label={playing ? 'Pause' : 'Play'}>
        <Icon name={playing ? 'pause' : 'play'} size={18} />
      </button>
    </div>
  );
}
