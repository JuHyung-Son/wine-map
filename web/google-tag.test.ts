import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
const source = readFileSync(new URL("./public/google-tag.js", import.meta.url), "utf8");
function run(hostname: string) {
  const scripts: any[] = [];
  const window: any = {};
  const context = { window, location: {hostname,origin:"https://"+hostname,pathname:"/s/private"}, URL,
    document:{referrer:"https://example.com/?private=x",querySelector:()=>scripts[0],createElement:()=>({dataset:{}}),head:{appendChild:(s:any)=>scripts.push(s)}} };
  runInNewContext(source,context); runInNewContext(source,context);
  return {scripts,calls:(window.dataLayer??[]).map((a:any)=>Array.from(a))};
}
it("does not load the advertising tag on localhost",()=>expect(run("127.0.0.1").scripts).toHaveLength(0));
it("loads once, denies ad consent before config and removes private URL data",()=>{
  const {scripts,calls}=run("winegis.com");
  expect(scripts).toHaveLength(1);
  expect(scripts[0].src).toContain("AW-936200760");
  expect(calls[0]).toEqual(["consent","default",{ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"}]);
  expect(calls[3]).toEqual(["config","AW-936200760",{allow_ad_personalization_signals:false,page_location:"https://winegis.com/s/shared",page_referrer:"https://example.com"}]);
});
