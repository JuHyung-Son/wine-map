import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
const source = readFileSync(new URL("./public/google-tag.js", import.meta.url), "utf8");
function run(hostname: string, gaId?: string) {
  const scripts: any[] = [];
  const window: any = {};
  const context = { window, location: {hostname,origin:"https://"+hostname,pathname:gaId?"/en/regions/meursault":"/s/private",href:"https://"+hostname+"/en/regions/meursault?utm_source=threads&utm_medium=social&secret=private"}, URL, URLSearchParams,
    document:{currentScript:{dataset:{gaId}},documentElement:{lang:"en"},referrer:"https://example.com/?private=x",querySelector:()=>scripts[0],createElement:()=>({dataset:{}}),head:{appendChild:(s:any)=>scripts.push(s)}} };
  runInNewContext(source,context); runInNewContext(source,context);
  return {scripts,calls:(window.dataLayer??[]).map((a:any)=>Array.from(a))};
}
it("does not load the Google tag on localhost",()=>expect(run("127.0.0.1").scripts).toHaveLength(0));
it.each([undefined, "G-NME0XLZP09"])("loads GA4 once without Google Ads (data-ga-id: %s)",(gaId)=>{
  const {scripts,calls}=run("winegis.com",gaId);
  expect(scripts).toHaveLength(1);
  expect(scripts[0]).toMatchObject({async:true,dataset:{googleTag:""}});
  expect(scripts[0].src).toContain("gtag/js?id=G-NME0XLZP09");
  expect(scripts[0].src).not.toContain("AW-");
  expect(calls.some(([cmd,id]: unknown[])=>cmd==="config" && /^AW-/.test(String(id)))).toBe(false);
  expect(calls.map((c:any)=>c[0])).toEqual(gaId ? ["js","config"] : ["js"]);
});

it("uses the guide's data-ga-id for the library URL",()=>{
  expect(run("winegis.com","G-TEST123456").scripts[0].src).toContain("gtag/js?id=G-TEST123456");
});

it("configures GA once only for static guides, preserving campaign labels without private query data",()=>{
 const {calls}=run("winegis.com","G-NME0XLZP09");
 const ga=calls.filter((c:any)=>c[0]==="config"&&c[1]==="G-NME0XLZP09");
 expect(ga).toHaveLength(1);
 expect(ga[0][2]).toEqual({allow_google_signals:false,allow_ad_personalization_signals:false,page_location:"https://winegis.com/en/regions/meursault?utm_source=threads&utm_medium=social",page_referrer:"https://example.com",ui_language:"en"});
 expect(run("winegis.com").calls.filter((c:any)=>c[1]==="G-NME0XLZP09")).toHaveLength(0);
 expect(run("127.0.0.1","G-NME0XLZP09").calls).toHaveLength(0);
});
