import { Icon } from '../icons/Icon';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PageRow } from '../db/db';
import { saveFileId } from '../db/files';
import { useFileUrl } from '../tracker/shared/useFileUrl';
import { normalizePageCover } from './cover';
import { EmojiPicker } from './EmojiPicker';
import { breadcrumb } from './tree';

interface Props {
  page: PageRow; pages: PageRow[]; islandName: string;
  onTitle: (title: string) => void; onIcon: (emoji: string) => void; onCover: (fileId: string | undefined) => void;
  onSelect: (id: string) => void; onOpenIslands: () => void;
  /** Extra buttons next to the cover buttons (the Aa menu). */
  tools?: React.ReactNode;
}

/** Breadcrumb, cover banner, icon and title of the open page. */
export function PageHeader({ page, pages, islandName, onTitle, onIcon, onCover, onSelect, onOpenIslands, tools }: Props) {
  const cover = useFileUrl(page.coverFileId);
  const [picker, setPicker] = useState(false);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const chain = breadcrumb(pages, page.id);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setErr('That file is not an image.'); return; }
    setErr('');
    try {
      const blob = await normalizePageCover(f);
      onCover(await saveFileId(new File([blob], 'cover.jpg', { type: 'image/jpeg' })));
    }
    catch { setErr('Could not read that picture.'); }
  };

  return (
    <header className="ph">
      {page.coverFileId && (
        <div className="ph-cover">
          {cover && <img src={cover} alt="" />}
        </div>
      )}
      <nav className="ph-crumbs" aria-label="Breadcrumb">
        <ol>
          <li><button type="button" className="crumb" onClick={onOpenIslands} title="Open island list">{islandName}</button></li>
          {chain.map((p, i) => (
            <li key={p.id}>
              {i === chain.length - 1
                ? <span className="crumb cur" aria-current="page">{(p.icon ? p.icon + ' ' : '') + (p.title || 'Untitled')}</span>
                : <button type="button" className="crumb" onClick={() => onSelect(p.id)}>{(p.icon ? p.icon + ' ' : '') + (p.title || 'Untitled')}</button>}
            </li>
          ))}
        </ol>
        <span className="ph-tools">
          {tools}
          <label className="btn small file-btn">{page.coverFileId ? 'Replace cover' : 'Add cover'}
            <input ref={file} type="file" accept="image/*" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {page.coverFileId && <button type="button" className="btn small" onClick={() => onCover(undefined)}>Remove cover</button>}
        </span>
      </nav>
      {err && <p className="qa-warn" role="alert">{err}</p>}
      <div className="ph-title">
        <button type="button" className={'ph-icon' + (page.icon ? '' : ' empty')} onClick={() => setPicker(true)} aria-haspopup="dialog"
          aria-label={page.icon ? `Page icon ${page.icon}. Change` : 'Add page icon'}>{page.icon ?? <Icon name="plus" size={20} />}</button>
        <input className="page-title" value={page.title} placeholder="Untitled" aria-label="Page title" onChange={(e) => onTitle(e.target.value)} />
      </div>
      {picker && createPortal(<EmojiPicker current={page.icon} onPick={onIcon} onClose={() => setPicker(false)} />, document.body)}
    </header>
  );
}
