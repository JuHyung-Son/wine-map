import { useSyncExternalStore, type ReactNode } from "react";
import en from "./locales/en.json";

/** Display order of every language list on the site. */
export const LANGUAGES = { fr: "Français", it: "Italiano", es: "Español", en: "English", ja: "日本語", ko: "한국어" } as const;
export type Locale = keyof typeof LANGUAGES;
const KEY = "winegis.language";
export const isLocale = (v: string | null | undefined): v is Locale => !!v && Object.hasOwn(LANGUAGES, v);
export function preferredLocale(saved: string | null, country: string, language = ""): Locale {
  if (isLocale(saved)) return saved;
  if (isLocale(language)) return language;
  return country === "KR" ? "ko" : country === "JP" ? "ja" : "en";
}
/** First supported language in the browser's preference order: the client-side form of Accept-Language. */
export function browserLanguage(preferences: readonly string[]): Locale | "" {
  return preferences.map(tag => tag.toLowerCase().split("-")[0]).find(isLocale) ?? "";
}
function savedLocale(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
// Resolve the first visit before rendering so the map does not flash another language.
// URL/shared-map language is explicit; it must not be replaced by geolocation.
export async function initializeLocale(): Promise<void> {
  const explicit = new URLSearchParams(location.search).get("lang");
  const saved = savedLocale();
  const chosen = isLocale(explicit) ? explicit : saved;
  if (isLocale(chosen)) {
    await loadLocale(chosen);
    locale = chosen;
    return;
  }
  let country = "", language = "";
  try {
    const response = await fetch("/api/locale", { cache: "no-store", signal: AbortSignal.timeout(2000) });
    if (response.ok) {
      const data = await response.json();
      if (typeof data.country === "string") country = data.country;
      if (typeof data.language === "string") language = data.language;
    }
  } catch { /* Offline or failed lookup: the browser languages below still apply. */ }
  // The CDN may not forward Accept-Language, so the same preference is also read here.
  const detected = preferredLocale(null, country, language || browserLanguage(navigator.languages));
  await loadLocale(detected);
  locale = detected;
  try { localStorage.setItem(KEY, locale); } catch { /* private browsing */ }
}
let locale: Locale = typeof window === "undefined" ? "ko" : "en";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getLocale = () => locale;
// The server snapshot follows the module locale so static pages render in the language being built.
export const useLocale = () => useSyncExternalStore(subscribe, getLocale, getLocale);
let requested: Locale = locale;
export async function setLocale(value: Locale, persist = true): Promise<void> {
  requested = value;
  if (!catalogs[value]) {
    try { await loadLocale(value); }
    catch (error) {
      console.error("Failed to load language", value, error);
      return;
    }
    if (requested !== value) return;
  }
  locale = value;
  try { if (persist) localStorage.setItem(KEY, value); } catch { /* selection still works without storage */ }
  if (typeof document !== "undefined") {
    document.documentElement.lang = value;
    const url = new URL(location.href);
    url.searchParams.set("lang", value);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }
  listeners.forEach(listener => listener());
}

// Korean source messages are stable catalog keys. Place names and source URLs
// remain unchanged; translations never mutate API data or map feature IDs.
type Catalog = Record<string, string>;
const catalogs: Partial<Record<Locale, Catalog>> = { en };
const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function compilePatterns(catalog: Catalog) {
  return Object.entries(catalog).filter(([key]) => /\{\d+\}/.test(key)).map(([key, value]) => ({
    expression: new RegExp("^" + key.split(/\{\d+\}/).map(escape).join("(.*?)") + "$"), value,
  })).sort((a, b) => b.expression.source.length - a.expression.source.length);
}
const patterns: Partial<Record<Locale, ReturnType<typeof compilePatterns>>> = { en: compilePatterns(en) };
const pending: Partial<Record<Locale, Promise<void>>> = {};
const loaders: Record<Exclude<Locale, "en">, () => Promise<{ default: Catalog }>> = {
  fr: () => import("./locales/fr.json"),
  it: () => import("./locales/it.json"),
  es: () => import("./locales/es.json"),
  ja: () => import("./locales/ja.json"),
  ko: () => import("./locales/ko.json"),
};
export async function loadLocale(lang: Locale): Promise<void> {
  if (lang === "en" || catalogs[lang]) return;
  return pending[lang] ??= loaders[lang]()
    .then(({default: catalog}) => {
      patterns[lang] = compilePatterns(catalog);
      catalogs[lang] = catalog;
    }).finally(() => { delete pending[lang]; });
}

export function translate(value: string): string;
export function translate(value: string | undefined): string | undefined;
export function translate(value: string | undefined, depth: number): string | undefined;
export function translate(value: string | undefined, depth = 0): string | undefined {
  if (value === undefined) return value;
  const key = normalize(value), catalog = catalogs[locale];
  const exact = catalog?.[key];
  const surround = (s: string) => (/^\s/.test(value) ? " " : "") + s + (/\s$/.test(value) ? " " : "");
  if (exact !== undefined) return surround(exact);
  if (locale === "ko" || !/[가-힣]/.test(value)) return value;
  if (depth < 5) {
    for (const p of patterns[locale] ?? []) {
      const match = key.match(p.expression);
      if (match) return surround(p.value.replace(/\{(\d+)\}/g, (_, i) => translate(match[Number(i) + 1], depth + 1) ?? ""));
    }
    // Display lists composed from separately translated labels.
    if (value.includes(" · ") || value.includes("\n")) return value.split(/( · |\n)/).map(s => /^( · |\n)$/.test(s) ? s : translate(s, depth + 1)).join("");
  }
  return value;
}

// Latin-script languages use the original name alone; Korean and Japanese may add a local spelling.
export function nameAlias(name: string, korean?: string): string | undefined {
  if ((locale !== "ko" && locale !== "ja") || !korean) return;
  const alias = translate(korean);
  if (alias !== name && (locale === "ko" || !/[가-힣]/u.test(alias))) return alias;
}

/** Translate display text only, never React elements, callbacks or attributes such as IDs. */
export function text(value: ReactNode): ReactNode {
  if (typeof value === "string") return translate(value);
  if (Array.isArray(value)) return value.map(text);
  return value;
}
