import { cleanIcon } from './newtab';

// ── The Google account ─────────────────────────────────────────────────────
// Google lets no other page show its account menu: the button opens Google's own pages. The name
// and the picture come only if the person asks for them, through Google's own consent window.
export const MAIL = 'https://mail.google.com/mail/';
const withReturn = (page: string): string => `https://accounts.google.com/${page}?${new URLSearchParams({ continue: MAIL })}`;

export const ACCOUNT_LINKS = [
  { key: 'accountSwitch', url: withReturn('AccountChooser') },
  { key: 'accountAdd', url: withReturn('AddSession') },
  { key: 'accountManage', url: 'https://myaccount.google.com/' },
] as const;

/** The letter shown while there is no picture. */
export const initialOf = (name: string): string => [...name.trim()][0]?.toUpperCase() ?? '';

/** Who the extension is for Google. It is public, not a secret; while empty, connecting is not offered. */
export const GOOGLE_CLIENT_ID = '423869768047-v5598geslikeklja2sqb1u1aul9fs7js.apps.googleusercontent.com' as string;

/** Kept in this computer only: the order of the accounts and who is signed in change from one to another. */
export const ACCOUNT_KEY = 'googleAccount';

export interface Profile {
  name: string;
  /** The first name, for the greeting. */
  given: string;
  email: string;
  picture: string;
}
/** Which account the shortcuts of Google open: Google's choice, the connected one, or its number. */
export const OPENS = ['auto', 'linked', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
export type Opens = (typeof OPENS)[number];
export interface Account {
  profile: Profile | null;
  opens: Opens;
}

const word = (value: unknown, most: number): string => (typeof value === 'string' ? value.trim().slice(0, most) : '');

function cleanProfile(value: unknown): Profile | null {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const email = word(raw.email, 254);
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) return null;
  const name = word(raw.name, 80) || email;
  const picture = cleanIcon(raw.picture);
  return { name, given: word(raw.given, 30) || word(raw.name, 30), email, picture: picture.startsWith('https:') ? picture : '' };
}

/** A complete record from whatever was stored. */
export function cleanAccount(value: unknown): Account {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const profile = cleanProfile(raw.profile);
  const opens = OPENS.find((one) => one === raw.opens) ?? 'auto';
  return { profile, opens: opens === 'linked' && profile === null ? 'auto' : opens };
}

/** Google's consent window; it always lets the person pick among their accounts. */
export const signInUrl = (client: string, back: string, nonce: string): string =>
  `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: client, response_type: 'id_token', redirect_uri: back, scope: 'openid email profile', nonce, prompt: 'select_account' })}`;

/**
 * The profile in the address Google comes back with, or null when it is not the answer to this
 * question. Nothing is unlocked with it: it is only shown.
 */
export function profileFrom(answer: string, client: string, nonce: string, now: number): Profile | null {
  try {
    const token = new URLSearchParams(new URL(answer).hash.slice(1)).get('id_token') ?? '';
    const body = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0)))) as Record<string, unknown>;
    const fromGoogle = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
    if (!fromGoogle || claims.aud !== client || claims.nonce !== nonce || typeof claims.exp !== 'number' || claims.exp * 1000 < now) return null;
    return cleanProfile({ ...claims, given: claims.given_name });
  } catch {
    return null;
  }
}

const GOOGLE_APPS = new Set(['mail', 'calendar', 'drive', 'docs', 'meet', 'chat', 'keep', 'photos', 'contacts', 'tasks', 'myaccount'].map((app) => `${app}.google.com`));

/** The address of a Google app, told which account to open. One that already names an account stays as it is. */
export function forAccount(address: string, { profile, opens }: Account): string {
  const who = opens === 'linked' ? (profile?.email ?? '') : opens === 'auto' ? '' : opens;
  if (who === '' || !URL.canParse(address)) return address;
  const url = new URL(address);
  if (url.protocol !== 'https:' || !GOOGLE_APPS.has(url.hostname) || url.searchParams.has('authuser') || /\/u\/\d+(\/|$)/.test(url.pathname)) return address;
  url.searchParams.set('authuser', who);
  return url.href;
}
