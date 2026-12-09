// Admin passcode: the value of the ADMIN_PASSCODE secret in Supabase.
// Kept in sessionStorage (cleared when the tab closes) and attached to admin function calls.
const KEY = 'greenai-admin-passcode';

export const getAdminPasscode = (): string => {
  try {
    return window.sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};

export const setAdminPasscode = (v: string): void => {
  try {
    if (v) window.sessionStorage.setItem(KEY, v);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
};

// One place adds the header, so each admin service file stays untouched.
const nativeFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const pass = getAdminPasscode();
  if (pass && url.includes('/v1-admin-')) {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set('x-admin-passcode', pass);
    return nativeFetch(input, { ...init, headers });
  }
  return nativeFetch(input, init);
};
