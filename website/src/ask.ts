import site from '../site.json';

/** Where questions go. Empty in site.json, it hides the Ask button. A build made to try the panel sets VITE_ASK_URL. */
export const ASK_URL: string = import.meta.env.VITE_ASK_URL || site.ask;
export const MAX_QUESTION = 1000;
/** What the server takes: the last two questions and answers, each cut to this. */
export const MAX_TURN = 6000;
