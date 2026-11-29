import { useEffect, useState } from 'react';
import { getFile, saveFileId } from '../../db/files';

interface Props {
  imageId?: string; audioId?: string;
  onImage: (id?: string) => void; onAudio: (id?: string) => void;
  /** Ids created during this edit session, so cancelling can clean them up. */
  onCreated: (id: string) => void;
}

function useBlobUrl(id?: string) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let alive = true, made: string | undefined;
    setUrl(undefined);
    if (id) void getFile(id).then((r) => { if (alive && r) { made = URL.createObjectURL(r.blob); setUrl(made); } });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [id]);
  return url;
}

export function MediaFields({ imageId, audioId, onImage, onAudio, onCreated }: Props) {
  const img = useBlobUrl(imageId), aud = useBlobUrl(audioId);
  const [err, setErr] = useState('');

  const pick = async (file: File | undefined, kind: 'image' | 'audio', set: (id?: string) => void) => {
    if (!file) return;
    if (!file.type.startsWith(kind + '/')) { setErr(`That file is not ${kind === 'image' ? 'an image' : 'audio'}.`); return; }
    setErr('');
    const id = await saveFileId(file);
    onCreated(id);
    set(id);
  };

  return (
    <div className="media">
      <div className="media-col">
        <span className="lbl">Picture</span>
        {img && <img src={img} alt="Attached to this word" className="media-img" />}
        <div className="media-btns">
          <label className="btn small file-btn">{imageId ? 'Replace picture' : 'Add picture'}
            <input type="file" accept="image/*" onChange={(e) => { void pick(e.target.files?.[0], 'image', onImage); e.target.value = ''; }} />
          </label>
          {imageId && <button type="button" className="btn small" onClick={() => onImage(undefined)}>Remove</button>}
        </div>
      </div>
      <div className="media-col">
        <span className="lbl">Audio</span>
        {aud && <audio src={aud} controls className="media-aud" aria-label="Attached audio" />}
        <div className="media-btns">
          <label className="btn small file-btn">{audioId ? 'Replace audio' : 'Add audio'}
            <input type="file" accept="audio/*" onChange={(e) => { void pick(e.target.files?.[0], 'audio', onAudio); e.target.value = ''; }} />
          </label>
          {audioId && <button type="button" className="btn small" onClick={() => onAudio(undefined)}>Remove</button>}
        </div>
      </div>
      {err && <p className="qa-warn" role="alert">{err}</p>}
    </div>
  );
}
