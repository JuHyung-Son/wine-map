import { createRoot } from "react-dom/client";
import { setLocale } from "../locale";
import type { Key } from "./api";
import { Onboarding } from "./Onboarding";
import "../styles.css";

const query = new URLSearchParams(location.search);
const token = query.get("token"), txn = query.get("txn");
const key: Key | undefined = token ? { token } : txn ? { txn } : undefined;

void setLocale(query.get("lang") === "ko" ? "ko" : "en", false)
  .then(() => createRoot(document.getElementById("root")!).render(<Onboarding linkKey={key} />));
