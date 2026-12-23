import { afterEach, expect, it, vi } from 'vitest';
import { getLocale, initializeLocale, setLocale } from './locale';

afterEach(() => { vi.unstubAllGlobals(); setLocale('ko'); });
function setup(search='', saved:string|null=null, languages:string[]=[]) {
 const storage = new Map<string,string>(saved ? [['winegis.language', saved]] : []);
 const fetch = vi.fn().mockResolvedValue({ok:true,json:async()=>({country:'JP'})});
 vi.stubGlobal('location',{search});
 vi.stubGlobal('navigator',{languages});
 vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)});
 vi.stubGlobal('fetch',fetch);
 return {storage,fetch};
}
it('saves the first country result and does not request it on a later visit',async()=>{
 const {storage,fetch}=setup();
 await initializeLocale();
 expect(getLocale()).toBe('ja');expect(storage.get('winegis.language')).toBe('ja');
 fetch.mockResolvedValue({ok:true,json:async()=>({country:'KR'})});
 await initializeLocale();expect(getLocale()).toBe('ja');expect(fetch).toHaveBeenCalledTimes(1);
});
it('follows the language the server read from Accept-Language, then the browser list, before the country',async()=>{
 const {fetch,storage}=setup('',null,['it-IT','en']);
 fetch.mockResolvedValue({ok:true,json:async()=>({country:'JP',language:'fr'})});
 await initializeLocale();expect(getLocale()).toBe('fr');
 storage.clear();fetch.mockResolvedValue({ok:true,json:async()=>({country:'JP',language:''})}); // header not forwarded by the CDN
 await initializeLocale();expect(getLocale()).toBe('it');
 storage.clear();fetch.mockRejectedValue(new Error('offline'));
 await initializeLocale();expect(getLocale()).toBe('it');expect(storage.get('winegis.language')).toBe('it');
});
it('uses explicit links before the saved preference without a country request',async()=>{
 const {fetch,storage}=setup('?lang=ja','ko');
 await initializeLocale();expect(getLocale()).toBe('ja');expect(fetch).not.toHaveBeenCalled();
 expect(storage.get('winegis.language')).toBe('ko'); // shared links never overwrite preferences here
});
it('uses saved preferences without a country request',async()=>{
 const {fetch}=setup('','en');
 await initializeLocale();expect(getLocale()).toBe('en');expect(fetch).not.toHaveBeenCalled();
});
it('uses English when the country lookup fails, is unknown, or returns malformed data',async()=>{
 for(const response of [Promise.reject(new Error('offline')),Promise.resolve({ok:false}),Promise.resolve({ok:true,json:async()=>({country:'FR'})}),Promise.resolve({ok:true,json:async()=>null})]) {
  const {fetch,storage}=setup();fetch.mockReturnValue(response);
  await initializeLocale();expect(getLocale()).toBe('en');expect(storage.get('winegis.language')).toBe('en');
 }
});

it("ignores a late catalog after a newer language selection", async () => {
  vi.resetModules();
  const cold = await import("./locale");
  await cold.setLocale("en");
  const loading = cold.setLocale("ja");
  expect(cold.getLocale()).toBe("en");
  await cold.setLocale("en");
  await loading;
  expect(cold.translate("지도")).toBe("Map");
  await cold.setLocale("ja");
  expect(cold.translate("지도")).toBe("地図");
});
