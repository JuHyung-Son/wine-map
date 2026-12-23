import { LANGUAGES, loadLocale, type Locale } from "./src/locale";

await Promise.all((Object.keys(LANGUAGES) as Locale[]).map(loadLocale));
