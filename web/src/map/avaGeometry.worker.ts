import { dissolveAVARegions } from './avaGeometry';
self.onmessage = async (event: MessageEvent<string>) => {
 try {
  const response = await fetch(event.data);
  if (!response.ok) throw new Error(`AVA geometry HTTP ${response.status}`);
  const data = dissolveAVARegions(await response.json());
  self.postMessage({data});
 } catch (error) {
  self.postMessage({error:String(error)});
 }
};
