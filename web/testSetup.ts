import { loadLocale } from "./src/locale";

await Promise.all([loadLocale("ko"), loadLocale("ja")]);
