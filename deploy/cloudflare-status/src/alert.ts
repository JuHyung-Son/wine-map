import { COMPONENT_NAMES } from "./text";
import type { Transition } from "./state";

/** One JSON message for all changes of a run. `text` is what Slack-compatible webhooks show. */
export function alertBody(transitions: Transition[], at: number) {
  return {
    text: transitions.map((t) => `WineGIS ${COMPONENT_NAMES[t.component]}: ${t.from} → ${t.to}${t.detail ? ` (${t.detail})` : ""}`).join("\n"),
    checked_at: new Date(at).toISOString(),
    status_page: "https://status.winegis.com/",
    transitions,
  };
}

/** The webhook URL is a secret: errors are logged without it. */
export async function sendAlert(url: string | undefined, transitions: Transition[], at: number): Promise<void> {
  if (!url || !transitions.length) return;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(alertBody(transitions, at)),
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (!response.ok) console.error(`alert webhook answered ${response.status}`);
  } catch (error) {
    console.error(`alert webhook failed: ${error instanceof Error ? error.name : "unknown error"}`);
  }
}
