import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from '@blocknote/core';
import { SideMenuExtension } from '@blocknote/core/extensions';
import { DragHandleMenu, RemoveBlockItem, BlockColorsItem, getDefaultReactSlashMenuItems, useBlockNoteEditor, useComponentsContext, useExtensionState, usePortalElement, type DefaultReactSuggestionItem } from '@blocknote/react';
import { Icon } from '../icons/Icon';
import { PageGlyph } from './PageGlyph';
import { CALLOUT_VARIANTS, VARIANT_ICON, VARIANT_LABEL } from './callout';
import { ensureNotesIndex, notesSearch, useNotes } from './data';
import type { NotesEditor } from './schema';

/* ---------- "/" menu: BlockNote's own items plus the callouts ---------- */

const CALLOUT_ENTRIES = [
  { title: 'Callout', variant: 'info', subtext: 'Highlight a note on a soft background', aliases: ['callout', 'note', 'info', 'box'] },
  { title: 'Grammar rule', variant: 'rule', subtext: 'A rule worth remembering', aliases: ['rule', 'grammar', 'regel'] },
  { title: 'Example', variant: 'example', subtext: 'An example sentence', aliases: ['example', 'beispiel', 'sentence'] },
] as const;

export function slashItems(editor: NotesEditor, query: string): DefaultReactSuggestionItem[] {
  const callouts: DefaultReactSuggestionItem[] = CALLOUT_ENTRIES.map((c) => ({
    title: c.title, subtext: c.subtext, aliases: [...c.aliases], group: 'Callouts', icon: <Icon name={VARIANT_ICON[c.variant]} size={18} />,
    onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type: 'callout', props: { variant: c.variant, icon: '' } }),
  }));
  return filterSuggestionItems([...getDefaultReactSlashMenuItems(editor), ...callouts], query);
}

/* ---------- "@" menu: pages and words of this island ---------- */

export async function mentionItems(editor: NotesEditor, query: string, islandId: string, currentPageId: string): Promise<DefaultReactSuggestionItem[]> {
  await ensureNotesIndex();
  const { pages, words } = useNotes.getState();
  const q = query.trim();
  let pageIds: string[], wordIds: string[];
  if (q) {
    const hits = notesSearch(q, { islandId, limit: 40 });
    pageIds = hits.filter((h) => h.kind === 'page').map((h) => h.id);
    wordIds = hits.filter((h) => h.kind === 'word').map((h) => h.id);
  } else {
    pageIds = [...pages].filter(([, p]) => p.islandId === islandId).sort((a, b) => b[1].updatedAt - a[1].updatedAt).map(([id]) => id);
    wordIds = [...words].filter(([, w]) => w.islandId === islandId).map(([id]) => id);
  }
  const pageItems: DefaultReactSuggestionItem[] = pageIds.filter((id) => id !== currentPageId && pages.has(id)).slice(0, 6).map((id) => {
    const p = pages.get(id)!;
    return {
      title: p.title.trim() || 'Untitled', group: 'Pages', icon: <PageGlyph icon={p.icon} size={18} />,
      onItemClick: () => editor.insertInlineContent([{ type: 'pageLink', props: { pageId: id } }, ' ']),
    };
  });
  const wordItems: DefaultReactSuggestionItem[] = wordIds.filter((id) => words.has(id)).slice(0, 6).map((id) => {
    const w = words.get(id)!;
    return {
      title: (w.article ? w.article + ' ' : '') + w.lemma, subtext: w.meaning, group: 'Words', icon: <Icon name="book" size={18} />,
      onItemClick: () => editor.insertInlineContent([{ type: 'wordLink', props: { wordId: id } }, ' ']),
    };
  });
  return [...pageItems, ...wordItems];
}

/* ---------- block menu (the six dots): Turn into and Duplicate, next to BlockNote's Delete and Color ---------- */

type Target = { label: string; type: string; props?: Record<string, unknown> };
const TURN_INTO: Target[] = [
  { label: 'Text', type: 'paragraph' },
  { label: 'Heading 1', type: 'heading', props: { level: 1 } },
  { label: 'Heading 2', type: 'heading', props: { level: 2 } },
  { label: 'Heading 3', type: 'heading', props: { level: 3 } },
  { label: 'Toggle heading 1', type: 'heading', props: { level: 1, isToggleable: true } },
  { label: 'Toggle list', type: 'toggleListItem' },
  { label: 'Bulleted list', type: 'bulletListItem' },
  { label: 'Numbered list', type: 'numberedListItem' },
  { label: 'Check list', type: 'checkListItem' },
  { label: 'Quote', type: 'quote' },
  { label: 'Code', type: 'codeBlock' },
  ...CALLOUT_VARIANTS.map((v) => ({ label: 'Callout: ' + VARIANT_LABEL[v], type: 'callout', props: { variant: v, icon: '' } })),
];

const stripIds = (b: any): any => ({ ...b, id: undefined, children: (b.children ?? []).map(stripIds) });

function useBlock() {
  const editor = useBlockNoteEditor() as unknown as NotesEditor;
  const block = useExtensionState(SideMenuExtension, { editor: editor as never, selector: (s: any) => s?.block });
  return { editor, block: block as any };
}

function TurnIntoItem() {
  const C = useComponentsContext()!;
  const { editor, block } = useBlock();
  const portal = usePortalElement();
  const content = block ? (editor.schema.blockSpecs as Record<string, any>)[block.type]?.config?.content : undefined;
  if (!block || content !== 'inline') return null;
  return (
    <C.Generic.Menu.Root position="right" sub portalElement={portal}>
      <C.Generic.Menu.Trigger sub><C.Generic.Menu.Item className="bn-menu-item" subTrigger>Turn into</C.Generic.Menu.Item></C.Generic.Menu.Trigger>
      <C.Generic.Menu.Dropdown sub className="bn-menu-dropdown">
        {TURN_INTO.map((t) => (
          <C.Generic.Menu.Item key={t.label} className="bn-menu-item" onClick={() => editor.updateBlock(block, { type: t.type, props: t.props } as never)}>{t.label}</C.Generic.Menu.Item>
        ))}
      </C.Generic.Menu.Dropdown>
    </C.Generic.Menu.Root>
  );
}

function DuplicateItem() {
  const C = useComponentsContext()!;
  const { editor, block } = useBlock();
  if (!block) return null;
  return <C.Generic.Menu.Item className="bn-menu-item" onClick={() => editor.insertBlocks([stripIds(block)], block, 'after')}>Duplicate</C.Generic.Menu.Item>;
}

export function NotesDragHandleMenu() {
  return (
    <DragHandleMenu>
      <TurnIntoItem />
      <DuplicateItem />
      <BlockColorsItem>Color</BlockColorsItem>
      <RemoveBlockItem>Delete</RemoveBlockItem>
    </DragHandleMenu>
  );
}
