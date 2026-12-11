// Chips and backlinks ask the library to open a page or a word. Plain window events keep the editor free of library state.
export const OPEN_PAGE = 'ml:open-page';
export const OPEN_WORD = 'ml:open-word';

export const openPage = (id: string) => window.dispatchEvent(new CustomEvent<string>(OPEN_PAGE, { detail: id }));
export const openWord = (id: string) => window.dispatchEvent(new CustomEvent<string>(OPEN_WORD, { detail: id }));
