import { create } from 'zustand';
import { PLAYER } from '../config';
import { db, type Palette, type TrackRow } from '../db/db';
import { extractPalette, generateCover, normalizeCover } from './art';
import { readTags } from './metadata';

export interface TrackMeta {
  id: string; title: string; artist: string; palette: Palette; addedAt: number; coverUrl: string;
  /** The song's details exist but the audio file does not (restored from a backup without music). */
  audioMissing: boolean;
}

interface PlayerState {
  ready: boolean;
  tracks: TrackMeta[];
  currentId: string | null;
  playing: boolean;
  time: number;
  duration: number;
  volume: number;
  busy: boolean;
  message: string | null;
  init: () => Promise<void>;
  dispose: () => void;
  persist: () => void;
  toggle: () => Promise<void>;
  next: () => Promise<void>;
  prev: () => Promise<void>;
  seek: (t: number) => void;
  setVolume: (v: number) => void;
  addFiles: (files: File[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setCover: (id: string, file: File) => Promise<void>;
  attachAudio: (id: string, file: File) => Promise<void>;
}

// One audio element for the whole app: never recreated when the mode changes.
let audio: HTMLAudioElement | null = null;
let audioUrl: string | null = null;
let gen = 0; // bumped on init/dispose so stale async work is dropped
let loadToken = 0;
let lastSave = 0;
let msgTimer: number | undefined;

const toMeta = (r: TrackRow): TrackMeta => ({
  id: r.id, title: r.title, artist: r.artist, palette: r.palette, addedAt: r.addedAt, coverUrl: URL.createObjectURL(r.cover), audioMissing: !!r.audioMissing,
});

export const usePlayer = create<PlayerState>((set, get) => {
  const flash = (message: string) => {
    set({ message });
    clearTimeout(msgTimer);
    msgTimer = window.setTimeout(() => set({ message: null }), 6000);
  };

  const getAudio = () => {
    if (audio) return audio;
    const a = new Audio();
    a.preload = 'metadata';
    a.addEventListener('timeupdate', () => {
      set({ time: a.currentTime });
      if (!a.paused && Date.now() - lastSave > PLAYER.saveEveryMs) get().persist();
    });
    const dur = () => set({ duration: Number.isFinite(a.duration) ? a.duration : 0 });
    a.addEventListener('loadedmetadata', dur);
    a.addEventListener('durationchange', dur);
    a.addEventListener('play', () => set({ playing: true }));
    a.addEventListener('pause', () => { set({ playing: false }); get().persist(); });
    a.addEventListener('ended', () => {
      // Chrome pauses before 'ended', so a normal step would think we were stopped.
      if (get().tracks.length > 1) void step(1, true, true);
      else { a.currentTime = 0; set({ time: 0 }); }
    });
    a.addEventListener('error', () => { if (a.getAttribute('src')) flash('This file could not be played.'); });
    audio = a;
    return a;
  };

  const clearAudio = () => {
    const a = getAudio();
    a.pause(); a.removeAttribute('src'); a.load();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = null;
  };

  /** Load a track into the audio element. Paused unless autoplay is true. */
  const load = async (id: string, autoplay: boolean, position = 0) => {
    const token = ++loadToken;
    const row = await db.tracks.get(id);
    if (!row || token !== loadToken) return;
    const a = getAudio();
    if (row.audioMissing) {
      // Nothing to play: show the song, stay silent, let the person attach the file.
      clearAudio();
      set({ currentId: id, time: 0, duration: 0, playing: false });
      get().persist();
      return;
    }
    const url = URL.createObjectURL(row.audio);
    a.src = url;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = url;
    a.volume = get().volume;
    if (position > 0) a.addEventListener('loadedmetadata', () => { a.currentTime = position; set({ time: position }); }, { once: true });
    set({ currentId: id, time: position, duration: 0 });
    get().persist();
    if (autoplay) await a.play().catch(() => { });
  };

  /** Move to the next/previous track, keeping the current play state unless `play` is given. */
  const step = async (dir: 1 | -1, play?: boolean, autoAdvance = false) => {
    const { tracks, currentId } = get();
    if (!tracks.length) return;
    const i = tracks.findIndex((t) => t.id === currentId);
    let target = tracks[(i + dir + tracks.length) % tracks.length];
    // When the music moves on by itself, skip songs that have no audio. A tap on next/prev still lands on them.
    if (autoAdvance) {
      for (let k = 1; k <= tracks.length && target.audioMissing; k++) target = tracks[(i + dir * (k + 1) + tracks.length * (k + 1)) % tracks.length];
      if (target.audioMissing) return;
    }
    await load(target.id, play ?? !getAudio().paused);
  };

  return {
    ready: false, tracks: [], currentId: null, playing: false, time: 0, duration: 0,
    volume: PLAYER.defaultVolume, busy: false, message: null,

    async init() {
      if (get().ready) return;
      const my = ++gen;
      const [rows, st] = await Promise.all([db.tracks.orderBy('addedAt').toArray(), db.player.get('state')]);
      if (my !== gen) return;
      const volume = st?.volume ?? PLAYER.defaultVolume;
      const tracks = rows.map(toMeta);
      set({ tracks, volume, ready: true });
      const cur = rows.find((r) => r.id === st?.currentId) ?? rows[0];
      if (cur) await load(cur.id, false, cur.id === st?.currentId ? st.position : 0); // restore paused
    },

    dispose() {
      gen++; loadToken++;
      get().persist();
      if (audio) clearAudio();
      get().tracks.forEach((t) => URL.revokeObjectURL(t.coverUrl));
      set({ ready: false, tracks: [], currentId: null, playing: false, time: 0, duration: 0 });
    },

    persist() {
      lastSave = Date.now();
      const { currentId, volume, ready } = get();
      if (!ready) return;
      void db.player.put({ id: 'state', currentId, volume, position: audio?.currentTime ?? 0 });
    },

    async toggle() {
      const { currentId, tracks } = get();
      if (!currentId) { if (tracks[0]) await load(tracks[0].id, true); return; }
      if (tracks.find((t) => t.id === currentId)?.audioMissing) { flash('This song has no audio file yet. Use "Attach audio" to add it.'); return; }
      const a = getAudio();
      if (a.paused) await a.play().catch(() => flash('Press play again to start the music.'));
      else a.pause();
    },

    next: () => step(1),
    async prev() {
      const a = getAudio();
      if (a.currentTime > 3) { a.currentTime = 0; set({ time: 0 }); return; }
      await step(-1);
    },

    seek(t) { getAudio().currentTime = t; set({ time: t }); },
    setVolume(v) { getAudio().volume = v; set({ volume: v }); get().persist(); },

    async addFiles(files) {
      const my = gen;
      const list = files.filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(f.name));
      if (!list.length) { flash('Pick audio files (mp3, m4a, ogg, wav, flac).'); return; }
      set({ busy: true });
      const added: TrackMeta[] = [];
      let failed = 0;
      const t0 = Date.now();
      for (const [i, f] of list.entries()) {
        try {
          const tags = await readTags(f);
          let cover: Blob | null = null;
          if (tags.cover) cover = await normalizeCover(tags.cover).catch(() => null);
          cover ??= await generateCover(tags.title);
          const row: TrackRow = {
            id: crypto.randomUUID(), title: tags.title, artist: tags.artist, audio: f, cover,
            palette: await extractPalette(cover), addedAt: t0 + i,
          };
          await db.tracks.add(row);
          added.push(toMeta(row));
        } catch { failed++; }
      }
      if (my !== gen) return;
      set((s) => ({ tracks: [...s.tracks, ...added], busy: false }));
      if (failed) flash(`${failed} file${failed > 1 ? 's' : ''} could not be added.`);
      if (!get().currentId && added[0]) await load(added[0].id, true);
    },

    async remove(id) {
      const { tracks, currentId, playing } = get();
      const idx = tracks.findIndex((t) => t.id === id);
      if (idx < 0) return;
      await db.tracks.delete(id);
      URL.revokeObjectURL(tracks[idx].coverUrl);
      const left = tracks.filter((t) => t.id !== id);
      set({ tracks: left });
      if (currentId !== id) return;
      if (left.length) await load(left[Math.min(idx, left.length - 1)].id, playing);
      else { loadToken++; clearAudio(); set({ currentId: null, time: 0, duration: 0, playing: false }); get().persist(); }
    },

    async attachAudio(id, file) {
      if (!(file.type.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(file.name))) { flash('Pick an audio file (mp3, m4a, ogg, wav, flac).'); return; }
      await db.tracks.where('id').equals(id).modify((r) => { r.audio = file; delete r.audioMissing; });
      set((s) => ({ tracks: s.tracks.map((t) => (t.id === id ? { ...t, audioMissing: false } : t)) }));
      if (get().currentId === id) await load(id, false);
    },

    async setCover(id, file) {
      try {
        const cover = await normalizeCover(file);
        const palette = await extractPalette(cover);
        await db.tracks.update(id, { cover, palette });
        const coverUrl = URL.createObjectURL(cover);
        const old = get().tracks.find((t) => t.id === id)?.coverUrl;
        set((s) => ({ tracks: s.tracks.map((t) => (t.id === id ? { ...t, coverUrl, palette } : t)) }));
        if (old) URL.revokeObjectURL(old);
      } catch { flash('That image could not be used as a cover.'); }
    },
  };
});
