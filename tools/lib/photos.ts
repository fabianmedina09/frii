// ── Where the photo of the day comes from ───────────────────────────────────
// Every source is free, needs no key and allows this use. Google Earth is out: its guidelines
// do not let its pictures be embedded in apps.
export const PHOTO_SOURCES = ['picsum', 'commons', 'earth', 'space'] as const;
export type PhotoFrom = (typeof PHOTO_SOURCES)[number];

export interface Photo {
  url: string;
  /** Who made it and its licence, shown on the page; empty when none is asked for. */
  credit: string;
  link: string;
}

/** The photo of the day of Commons, kept until the next day. */
export const PHOTO_KEY = 'dailyPhoto';

export const cleanPhotoFrom = (value: unknown): PhotoFrom => PHOTO_SOURCES.find((source) => source === value) ?? 'picsum';

export const dayKey = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** The same photo all day: the day is the seed. */
export const photoUrl = (date: Date): string => `https://picsum.photos/seed/frii-${dayKey(date)}/1920/1080`;

/** Pictures of images.nasa.gov, chosen by eye: wide, sharp and with no text or people. */
export const NASA: Record<'earth' | 'space', readonly string[]> = {
  earth: [
    'iss071e449837',
    'iss043e059141',
    'iss069e060925',
    'GSFC_20171208_Archive_e001812',
    'iss074e0603582',
    'iss040e080833',
    'iss030e119777',
    'iss064e002482',
    'GSFC_20171208_Archive_e000948',
    'iss063e084654',
    'iss072e646033',
    'GSFC_20171208_Archive_e001969',
    'iss047e141619',
    'iss074e0603585',
    'iss061e123468',
    'GSFC_20171208_Archive_e001985',
    'iss071e218069',
    'iss058e005282',
    'GSFC_20171208_Archive_e001950',
    'iss01e5113',
    'iss061e123823',
  ],
  space: [
    'carina_nebula',
    'GSFC_20171208_Archive_e002154',
    'PIA06193',
    'GSFC_20171208_Archive_e002076',
    'PIA26276',
    'GSFC_20171208_Archive_e002152',
    'PIA23121',
    'PIA09579',
    'GSFC_20171208_Archive_e002153',
    'PIA15416',
    'GSFC_20171208_Archive_e000001',
    'PIA03096',
    'GSFC_20171208_Archive_e000118',
    'PIA25163',
    'PIA03515',
    'GSFC_20171208_Archive_e001033',
  ],
};

/** The photo that needs no question first: one of NASA in turn, or the one of Picsum. */
export function photoOf(from: PhotoFrom, date: Date): Photo {
  if (from !== 'earth' && from !== 'space') return { url: photoUrl(date), credit: '', link: '' };
  const list = NASA[from];
  // Counted in UTC from the local date, so a change of hour never skips or repeats a day.
  const id = list[Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000) % list.length] as string;
  return { url: `https://images-assets.nasa.gov/image/${id}/${id}~large.jpg`, credit: 'NASA', link: `https://images.nasa.gov/details/${id}` };
}

/** Asks Wikimedia Commons for its picture of that day, with its author and licence. */
export const commonsUrl = (date: Date): string =>
  `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'images', titles: `Template:Potd/${dayKey(date)}`,
    prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: '1920', iiextmetadatafilter: 'Artist|LicenseShortName',
  })}`;

const onWikimedia = (url: unknown): url is string => typeof url === 'string' && /^https:\/\/([a-z]+\.)*wikimedia\.org\//.test(url);
const plain = (html: unknown): string => (typeof html === 'string' ? html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) : '');

/** The picture in the answer; null when that day has none, or it is a video. */
export function parseCommons(data: unknown): Photo | null {
  const pages = (data as { query?: { pages?: unknown } } | null)?.query?.pages;
  for (const page of Array.isArray(pages) ? pages : []) {
    const info = (page as { imageinfo?: Record<string, unknown>[] } | null)?.imageinfo?.[0];
    if (!info || typeof info.mime !== 'string' || !info.mime.startsWith('image/') || !onWikimedia(info.thumburl) || !onWikimedia(info.descriptionurl)) continue;
    const meta = (info.extmetadata ?? {}) as Record<string, { value?: unknown } | undefined>;
    const credit = [plain(meta.Artist?.value), plain(meta.LicenseShortName?.value), 'Wikimedia Commons'].filter((part) => part !== '').join(' · ');
    return { url: info.thumburl, credit, link: info.descriptionurl };
  }
  return null;
}

/** The kept one, if it is of that day. */
export function keptPhoto(kept: unknown, date: Date): Photo | null {
  const raw = kept as (Partial<Photo> & { day?: unknown }) | null | undefined;
  if (raw?.day !== dayKey(date) || !onWikimedia(raw.url) || !onWikimedia(raw.link) || typeof raw.credit !== 'string') return null;
  return { url: raw.url, credit: raw.credit, link: raw.link };
}
