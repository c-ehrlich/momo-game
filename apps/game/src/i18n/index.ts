import { en } from "./en";
import { ja } from "./ja";

/**
 * Text in the player's language. One catalog per language (`en.ts` is the source; `ja.ts` must
 * have the same keys, or it doesn't compile). `t("act.buy")` looks up the current language;
 * `{name}` placeholders become typed parameters: `t("x", { name })`.
 *
 * Builders call `t()` while they build, so a level's labels and signs are in the language it was
 * built in; `setLocale` tells listeners (`main.ts` rebuilds the current level). Data defined at
 * module scope (gift names, level names, item labels) holds keys (`MsgKey`) and is translated
 * where it's shown.
 *
 * Signs that stand in Japan stay in Japanese whatever the setting (they're part of the place);
 * `translate("ja", key)` draws a translated name on one of them.
 */

export const LOCALES = { en: "English", ja: "にほんご" } as const;
export type Locale = keyof typeof LOCALES;
export type MsgKey = keyof typeof en;
export type Catalog = { [K in MsgKey]: string };

/** The names of the `{placeholders}` in a text. */
export type Params<S extends string> = S extends `${string}{${infer P}}${infer Rest}` ? P | Params<Rest> : never;
type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never;
/** A literal key checks its placeholders; a key held as `MsgKey` (data tables) may pass some or none. */
type Args<K extends MsgKey> =
  true extends IsUnion<K>
    ? [params?: Record<string, string | number>]
    : [Params<(typeof en)[K]>] extends [never]
      ? []
      : [params: Record<Params<(typeof en)[K]>, string | number>];

const CATALOGS: Record<Locale, Catalog> = { en, ja };
const KEY = "momo.locale.v1";
export const DEFAULT_LOCALE: Locale = "en";

const isLocale = (s: string | null): s is Locale => s !== null && s in LOCALES;

/** `?lang=ja` for this visit, else the saved choice, else English. */
function initial(): Locale {
  const url = new URLSearchParams(location.search).get("lang");
  if (isLocale(url)) return url;
  try {
    const saved = localStorage.getItem(KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // Storage blocked: use the default.
  }
  return DEFAULT_LOCALE;
}

let current = initial();
document.documentElement.lang = current;
const listeners = new Set<(l: Locale) => void>();

export function locale(): Locale {
  return current;
}

/** Switch language, remember it in this browser, and tell listeners. */
export function setLocale(l: Locale) {
  if (l === current) return;
  current = l;
  document.documentElement.lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    // Ignore: it just won't be remembered.
  }
  for (const f of listeners) f(l);
}

/** Call `f` after every language change. Returns a function that stops it. */
export function onLocaleChange(f: (l: Locale) => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

/** Whether a string is a message key (for data that holds either a key or plain text). */
export function isMsgKey(s: string): s is MsgKey {
  return s in en;
}

/** A message in a given language (falls back to English, then to the key). */
export function translate<K extends MsgKey>(l: Locale, key: K, ...args: Args<K>): string {
  const s = CATALOGS[l][key] ?? en[key] ?? key;
  const p: Record<string, string | number> | undefined = args[0];
  return p ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in p ? String(p[k]) : m)) : s;
}

/** A message in the current language. */
export function t<K extends MsgKey>(key: K, ...args: Args<K>): string {
  return translate(current, key, ...args);
}
