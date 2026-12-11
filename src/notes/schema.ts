import { BlockNoteSchema, defaultBlockSpecs, defaultInlineContentSpecs } from '@blocknote/core';
import { calloutBlock } from './callout';
import { pageLink, wordLink } from './chips';

/** The editor's block and inline types: BlockNote's defaults plus the callout block and the page and word chips. */
export const notesSchema = BlockNoteSchema.create({
  blockSpecs: { ...defaultBlockSpecs, callout: calloutBlock() },
  inlineContentSpecs: { ...defaultInlineContentSpecs, pageLink, wordLink },
});

export type NotesEditor = typeof notesSchema.BlockNoteEditor;
