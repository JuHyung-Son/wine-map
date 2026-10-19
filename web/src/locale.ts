import { useSyncExternalStore, type ReactNode } from "react";
import en from "./locales/en.json";
import ko from "./locales/ko.json";

export const LANGUAGES = { ko: "한국어", en: "English" } as const;
export type Locale = keyof typeof LANGUAGES;
const KEY = "winegis.language";
const valid = (v: string | null | undefined): v is Locale => !!v && Object.hasOwn(LANGUAGES, v);
export function preferredLocale(saved: string | null, browser: string): Locale {
  return valid(saved) ? saved : browser.toLowerCase().startsWith("ko") ? "ko" : "en";
}
function initial(): Locale {
  if (typeof window === "undefined") return "ko";
  const explicit = new URLSearchParams(location.search).get("lang");
  if (valid(explicit)) return explicit;
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch { /* private browsing */ }
  return preferredLocale(saved, navigator.language);
}
let locale = initial();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getLocale = () => locale;
export const useLocale = () => useSyncExternalStore(subscribe, getLocale, () => "ko" as Locale);
export function setLocale(value: Locale, persist = true) {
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
const catalogs: Record<Locale, Record<string, string>> = { ko, en };
const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = Object.fromEntries(Object.entries(catalogs).map(([language, catalog]) => [language,
  Object.entries(catalog).filter(([key]) => /\{\d+\}/.test(key)).map(([key, value]) => ({
    expression: new RegExp("^" + key.split(/\{\d+\}/).map(escape).join("(.*?)") + "$"), value,
  })).sort((a, b) => b.expression.source.length - a.expression.source.length),
]));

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
    for (const p of patterns[locale]) {
      const match = key.match(p.expression);
      if (match) return surround(p.value.replace(/\{(\d+)\}/g, (_, i) => translate(match[Number(i) + 1], depth + 1) ?? ""));
    }
    // Display lists composed from separately translated labels.
    if (value.includes(" · ") || value.includes("\n")) return value.split(/( · |\n)/).map(s => /^( · |\n)$/.test(s) ? s : translate(s, depth + 1)).join("");
  }
  return value;
}

/** Translate display text only, never React elements, callbacks or attributes such as IDs. */
export function text(value: ReactNode): ReactNode {
  if (typeof value === "string") return translate(value);
  if (Array.isArray(value)) return value.map(text);
  return value;
}
