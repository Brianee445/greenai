// Once someone has chatted, the home shortcuts and sample tasks never come back.
const KEY = 'greenai-has-chatted';

export function hasChatted(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markChatted(): void {
  try {
    window.localStorage.setItem(KEY, '1');
  } catch {
    /* ignore */
  }
}
