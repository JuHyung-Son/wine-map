import { dissolveAVARegions } from './avaGeometry';
import { fetchWithRetry, OUTAGE_DELAYS, RETRY_DELAYS, TRANSIENT_OWN } from './retry';
self.onmessage = async (event: MessageEvent<string>) => {
 try {
  // Same retry schedule as the map's own sources, so a deploy restart does not lose the AVA coverage.
  const response = await fetchWithRetry(event.data, { signal: new AbortController().signal }, fetch, RETRY_DELAYS, TRANSIENT_OWN, OUTAGE_DELAYS);
  const data = dissolveAVARegions(await response.json());
  self.postMessage({data});
 } catch (error) {
  self.postMessage({error:String(error)});
 }
};
