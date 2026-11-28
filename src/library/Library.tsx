import { useApp } from '../store/app';
import { Editor } from './Editor';
import { Sidebar } from './Sidebar';
import { useLibrary } from './useLibrary';
import './library.css';

/** Full-screen 2D notes workspace shown inside the library building. */
export default function Library() {
  const { pages, currentId, select, create, rename, remove } = useLibrary();
  const exit = useApp((s) => s.exitLibrary);
  const page = pages.find((p) => p.id === currentId);

  return (
    <div className="lib">
      <Sidebar pages={pages} currentId={currentId} onSelect={select} onCreate={create} onRemove={remove} />
      <main className="lib-main">
        <div className="lib-bar">
          <button className="exit" onClick={() => void exit()}>Exit to street <span>Esc</span></button>
        </div>
        {page && (
          <div className="lib-scroll">
            <article className="sheet">
              <input
                className="page-title"
                value={page.title}
                placeholder="Untitled"
                aria-label="Page title"
                onChange={(e) => rename(page.id, e.target.value)}
              />
              <Editor key={page.id} page={page} />
            </article>
          </div>
        )}
      </main>
    </div>
  );
}
