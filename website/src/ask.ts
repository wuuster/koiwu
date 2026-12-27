import site from '../site.json';

/** Where questions go. Empty in site.json, it hides the Ask button. A build made to try the panel sets VITE_ASK_URL. */
export const ASK_URL: string = import.meta.env.VITE_ASK_URL || site.ask;
export const MAX_QUESTION = 1000;
/** What the server takes: the last two questions and answers, each cut to this. */
export const MAX_TURN = 6000;
/** The most bytes the server takes in one request. */
export const MAX_BODY = 32 * 1024;

/** Why a question can't be sent, or an empty string. Every way into the panel goes through this. */
export const questionProblem = (text: string) => {
  const length = text.trim().length;
  return length > MAX_QUESTION ? `That is ${length.toLocaleString('en-US')} characters. The most is ${MAX_QUESTION.toLocaleString('en-US')}, so shorten it first.` : '';
};
