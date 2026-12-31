// ── The Google account button ──────────────────────────────────────────────
// Google lets no other page show its account menu, and the extension does not read who is
// signed in. The button opens Google's own pages, where the accounts and their pictures are.
const MAIL = 'https://mail.google.com/mail/';
const withReturn = (page: string): string => `https://accounts.google.com/${page}?${new URLSearchParams({ continue: MAIL })}`;

export const ACCOUNT_LINKS = [
  { key: 'accountSwitch', url: withReturn('AccountChooser') },
  { key: 'accountAdd', url: withReturn('AddSession') },
  { key: 'accountManage', url: 'https://myaccount.google.com/' },
] as const;

/** The letter shown while there is no picture. */
export const initialOf = (name: string): string => [...name.trim()][0]?.toUpperCase() ?? '';
