/** Each account's Rupa chat is saved apart, so one account never sees or continues another's (it holds financial detail). */
const PREFIX = 'assistant-chat:';

export const chatStorageKey = (account: string) => `${PREFIX}${account}`;

/** Forgets every saved chat in this browser: called on sign-out. Also removes the old shared key from before chats were per account. */
export function clearSavedChats() {
  try {
    for (const k of Object.keys(localStorage)) if (k === 'assistant-chat' || k.startsWith(PREFIX)) localStorage.removeItem(k);
  } catch {
    /* storage unavailable: nothing saved */
  }
}
