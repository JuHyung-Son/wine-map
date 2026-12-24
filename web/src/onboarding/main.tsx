import { createRoot } from "react-dom/client";
import { isLocale, setLocale } from "../locale";
import type { Key } from "./api";
import { Onboarding } from "./Onboarding";
import "../styles.css";

const query = new URLSearchParams(location.search);
const lang = query.get("lang");
const token = query.get("token"), txn = query.get("txn");
const key: Key | undefined = token ? { token } : txn ? { txn } : undefined;

void setLocale(isLocale(lang) ? lang : "en", false)
  .then(() => createRoot(document.getElementById("root")!).render(<Onboarding linkKey={key} />));
