import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsLocation, analyticsParams, pinCountBucket } from "./analytics";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });
describe("analytics privacy and event contract", () => {
  it("does not transmit free text and preserves zero and boolean values", () => {
    expect(analyticsParams({ search_term:"private@example.com", description:"secret token", message:"private", result_count:0, enabled:false, region:"burgundy", result_position:NaN })).toEqual({result_count:0,enabled:"false",region:"burgundy"});
  });
  it("only accepts controlled categories for media, scene and guide parameters", () => {
    expect(analyticsParams({media_type:"image",export_method:"share",action:"save",result:"share_resolved",guide_step:"video",scene_name:"private",folder_name:"private",file_name:"private",url:"private",coordinates:"private"})).toEqual({media_type:"image",export_method:"share",action:"save",result:"share_resolved",guide_step:"video"});
    expect(analyticsParams({media_type:"private@example.com",export_method:"/private",action:"secret",result:"saved_to_photos",guide_step:"free text"})).toEqual({});
  });
  it("removes camera, arbitrary query strings, fragment and unsafe campaign values", () => {
    expect(analyticsLocation("https://winegis.com/?utm_source=threads&utm_campaign=a@b.com&email=a@b.com&camera=1,2&lang=en#secret")).toBe("https://winegis.com/?utm_source=threads&lang=en");
  });
  it("does not load GA locally", async () => {
    vi.stubEnv("DEV",false); vi.stubEnv("VITE_GA_ID","G-TEST");
    vi.stubGlobal("location", {hostname:"127.0.0.1"});
    const {initAnalytics,track}=await import("./analytics");
    expect(() => { initAnalytics(); track("search_results"); }).not.toThrow();
  });
  it("reuses the Ads loader and routes app events only to GA", async () => {
    vi.stubEnv("DEV",false); vi.stubEnv("VITE_GA_ID","G-TEST");
    const gtag=vi.fn(), append=vi.fn();
    vi.stubGlobal("window",{gtag,dataLayer:[],addEventListener:()=>{}});
    vi.stubGlobal("location",{hostname:"winegis.com",href:"https://winegis.com/?lang=en",search:"?lang=en"});
    vi.stubGlobal("navigator",{language:"en"});
    vi.stubGlobal("document",{referrer:"",querySelector:()=>({}),head:{appendChild:append},createElement:()=>({dataset:{}})});
    const {initAnalytics,track}=await import("./analytics");
    initAnalytics(); track("select_feature");
    expect(append).not.toHaveBeenCalled();
    expect(gtag.mock.calls.filter(c=>c[0]==="js")).toHaveLength(0);
    expect(gtag).toHaveBeenCalledWith("event","select_feature",expect.objectContaining({send_to:"G-TEST"}));
  });
  it("sends one initialization and sanitized context on production", async () => {
    vi.stubEnv("DEV",false); vi.stubEnv("VITE_GA_ID","G-TEST");
    const listeners: Record<string,()=>void> = {};
    const win = {dataLayer: [] as unknown[],addEventListener:(n:string,f:()=>void)=>{listeners[n]=f;}};
    vi.stubGlobal("window",win);
    vi.stubGlobal("location",{hostname:"winegis.com",href:"https://winegis.com/?token=secret",search:""});
    vi.stubGlobal("navigator",{language:"ko"});
    const append=vi.fn();
    vi.stubGlobal("document",{referrer:"https://example.com/?secret=yes",head:{appendChild:append},querySelector:()=>null,createElement:()=>({dataset:{}})});
    const {initAnalytics,track,setAnalyticsRegion}=await import("./analytics");
    initAnalytics(); initAnalytics(); setAnalyticsRegion("burgundy");
    track("select_feature",{region:"bordeaux",entry_point:"map",search_term:"secret"});
    const calls=win.dataLayer.map(x=>Array.from(x as ArrayLike<unknown>));
    expect(append).toHaveBeenCalledTimes(1);
    expect(calls[1][2]).toMatchObject({page_location:"https://winegis.com/",page_referrer:"https://example.com",allow_google_signals:false});
    expect(calls[2]).toEqual(["event","select_feature",{send_to:"G-TEST",selected_region:"burgundy",ui_language:"en",measurement_version:"3",region:"bordeaux",entry_point:"map"}]);
    for(let i=0;i<12;i++) listeners.error();
    expect(win.dataLayer).toHaveLength(13);
  });
});

it('only sends controlled sharing metadata, never pin text, coordinates or identifiers',()=>{
 expect(analyticsParams({interaction_source:'saved_scene',pin_count_bucket:'2-5',link_format:'short',title:'secret',memo:'private',position:'1,2',share_id:'secret',annotation_id:'secret'})).toEqual({interaction_source:'saved_scene',pin_count_bucket:'2-5',link_format:'short'});
 expect(analyticsParams({interaction_source:'private',pin_count_bucket:'37',link_format:'secret'})).toEqual({});
 expect([0,1,2,5,6,20,21,50].map(pinCountBucket)).toEqual(['0','1','2-5','2-5','6-20','6-20','21-50','21-50']);
 expect(analyticsLocation('https://winegis.com/s/secret?scene=private&lang=ko')).toBe('https://winegis.com/s/shared?lang=ko');
});

describe("exception error_code classification", () => {
  it("maps known patterns to allow-listed codes and never returns raw text", async () => {
    const {classifyException, EXCEPTION_CODES, analyticsParams} = await import("./analytics");
    const cases: [string, Parameters<typeof classifyException>[0], Parameters<typeof classifyException>[1]][] = [
      ["webgl2_unavailable", {error:{name:"GPUInitializationError",message:"WebGL2 is required to display this map"}}, "error"],
      ["webgl2_unavailable", {reason:{message:"Failed to initialize WebGL"}}, "rejection"],
      ["extension", {filename:"chrome-extension://abcdef/inject.js",message:"Cannot read properties of undefined"}, "error"],
      ["extension", {error:{stack:"Error\\n    at chrome-extension://abc/x.js:1:1"}}, "error"],
      ["script_error", {message:"Script error."}, "error"],
      ["chunk_load", {error:{name:"ChunkLoadError",message:"Loading chunk MapView failed"}}, "error"],
      ["chunk_load", {reason:{message:"Failed to fetch dynamically imported module: https://winegis.com/assets/a.js"}}, "rejection"],
      ["resize_observer", {message:"ResizeObserver loop completed with undelivered notifications."}, "error"],
      ["maplibre_uncaught", {filename:"https://winegis.com/assets/maplibre-gl-KdgAsoxL.js",message:"Style is not done loading",error:{message:"Style is not done loading",stack:"Error: Style is not done loading\\n    at https://winegis.com/assets/maplibre-gl-KdgAsoxL.js:1:1"}}, "error"],
      ["uncaught_error", {message:"Cannot read properties of undefined",error:{message:"Cannot read properties of undefined"}}, "error"],
      ["unhandled_rejection", {reason:{message:"network failed"}}, "rejection"],
    ];
    for (const [code, event, kind] of cases) {
      expect(classifyException(event, kind), code).toBe(code);
    }
    expect(classifyException(undefined, "error")).toBe("uncaught_error");
    expect(EXCEPTION_CODES).toEqual([
      "webgl2_unavailable","extension","script_error","chunk_load","resize_observer","maplibre_uncaught","uncaught_error","unhandled_rejection",
    ]);
    expect(analyticsParams({error_code:"webgl2_unavailable",message:"WebGL2 is required",filename:"https://winegis.com/assets/maplibre-gl.js",stack:"secret",description:"secret"})).toEqual({error_code:"webgl2_unavailable"});
  });

  it("sends only allow-listed exception codes to GA, never the original message", async () => {
    vi.stubEnv("DEV",false); vi.stubEnv("VITE_GA_ID","G-TEST");
    const listeners: Record<string, (event?: object) => void> = {};
    const win = {dataLayer: [] as unknown[],addEventListener:(n:string,f:(event?: object)=>void)=>{listeners[n]=f;}};
    vi.stubGlobal("window",win);
    vi.stubGlobal("location",{hostname:"winegis.com",href:"https://winegis.com/",search:""});
    vi.stubGlobal("navigator",{language:"en"});
    vi.stubGlobal("document",{referrer:"",head:{appendChild:vi.fn()},querySelector:()=>null,createElement:()=>({dataset:{}})});
    const {initAnalytics}=await import("./analytics");
    initAnalytics();
    listeners.error?.({message:"GPUInitializationError: WebGL2 is required to display this map",error:{name:"GPUInitializationError",message:"WebGL2 is required to display this map"}});
    listeners.error?.({message:"Script error."});
    listeners.unhandledrejection?.({reason:{message:"Failed to fetch dynamically imported module"}});
    const events=win.dataLayer.map(x=>Array.from(x as ArrayLike<unknown>)).filter(c=>c[0]==="event"&&c[1]==="exception");
    expect(events.map(c=>(c[2] as {error_code:string}).error_code)).toEqual(["webgl2_unavailable","script_error","chunk_load"]);
    for (const call of events) {
      const payload=JSON.stringify(call);
      expect(payload).not.toMatch(/WebGL2 is required|Script error|dynamically imported|maplibre|secret|@/);
      expect(Object.keys(call[2] as object).sort()).toEqual(["error_code","error_name","measurement_version","script_group","selected_region","send_to","ui_language"].sort());
    }
  });
});

describe("exception error_name and script_group", () => {
  const origin = "https://winegis.com";
  it("reports only built-in error names", async () => {
    const {classifyErrorName} = await import("./analytics");
    expect(classifyErrorName({error:new TypeError("secret user text")}, "error")).toBe("TypeError");
    expect(classifyErrorName({error:new RangeError("x")}, "error")).toBe("RangeError");
    expect(classifyErrorName({error:new Error("x")}, "error")).toBe("Error");
    expect(classifyErrorName({reason:new ReferenceError("x")}, "rejection")).toBe("ReferenceError");
    expect(classifyErrorName({error:new DOMException("x","QuotaExceededError")}, "error")).toBe("DOMException");
    class Custom extends Error { constructor() { super("a@b.com"); this.name = "PrivateCustomName"; } }
    expect(classifyErrorName({error:new Custom()}, "error")).toBe("other");
    expect(classifyErrorName({error:{message:"no name"}}, "error")).toBe("none");
  });
  it("falls back to a built-in name at the start of the message, and to none otherwise", async () => {
    const {classifyErrorName} = await import("./analytics");
    expect(classifyErrorName({message:"Uncaught TypeError: Cannot read properties of undefined"}, "error")).toBe("TypeError");
    expect(classifyErrorName({message:"SyntaxError: Unexpected token"}, "error")).toBe("SyntaxError");
    expect(classifyErrorName({message:"ErrorLike: not built in"}, "error")).toBe("none");
    expect(classifyErrorName({message:"Script error."}, "error")).toBe("none");
    expect(classifyErrorName({reason:"a plain string"}, "rejection")).toBe("none");
    expect(classifyErrorName(undefined, "error")).toBe("none");
  });
  it("groups the failing script without exposing its URL", async () => {
    const {classifyScriptGroup} = await import("./analytics");
    expect(classifyScriptGroup({filename:`${origin}/assets/index-Ab12.js`}, "error", origin)).toBe("app_bundle");
    expect(classifyScriptGroup({filename:`${origin}/assets/maplibre-gl-KdgAsoxL.js`}, "error", origin)).toBe("maplibre");
    expect(classifyScriptGroup({filename:"https://www.googletagmanager.com/gtag/js?id=G-X"}, "error", origin)).toBe("unknown");
    expect(classifyScriptGroup({filename:"not a url"}, "error", origin)).toBe("unknown");
    expect(classifyScriptGroup({filename:"", message:"Script error."}, "error", origin)).toBe("empty");
    expect(classifyScriptGroup(undefined, "error", origin)).toBe("empty");
  });
  it("uses the top of the stack when the event has no filename", async () => {
    const {classifyScriptGroup} = await import("./analytics");
    const stack = (url: string) => ({stack:`TypeError: x\n    at f (${url}:1:2)\n    at g (${origin}/assets/index-1.js:3:4)`});
    expect(classifyScriptGroup({error:stack(`${origin}/assets/maplibre-gl-1.js`)}, "error", origin)).toBe("maplibre");
    expect(classifyScriptGroup({reason:stack(`${origin}/assets/index-2.js`)}, "rejection", origin)).toBe("app_bundle");
    expect(classifyScriptGroup({error:{stack:"TypeError: x\n    at <anonymous>"}}, "error", origin)).toBe("empty");
  });
  it("sends the new fields from window errors without any raw text", async () => {
    vi.stubEnv("DEV",false); vi.stubEnv("VITE_GA_ID","G-TEST");
    const listeners: Record<string, (event?: object) => void> = {};
    const win = {dataLayer: [] as unknown[],addEventListener:(n:string,f:(event?: object)=>void)=>{listeners[n]=f;}};
    vi.stubGlobal("window",win);
    vi.stubGlobal("location",{hostname:"winegis.com",href:"https://winegis.com/",search:""});
    vi.stubGlobal("navigator",{language:"en"});
    vi.stubGlobal("document",{referrer:"",head:{appendChild:vi.fn()},querySelector:()=>null,createElement:()=>({dataset:{}})});
    vi.resetModules();
    const {initAnalytics}=await import("./analytics");
    initAnalytics();
    const boom = new TypeError("Cannot read properties of undefined (reading 'secret@example.com')");
    listeners.error?.({message:`Uncaught ${boom.message}`,filename:`${origin}/assets/index-Ab12.js`,error:boom});
    listeners.error?.({message:"Script error."});
    const events=win.dataLayer.map(x=>Array.from(x as ArrayLike<unknown>)).filter(c=>c[0]==="event"&&c[1]==="exception");
    expect(events.map(c=>{const p=c[2] as Record<string,string>;return [p.error_code,p.error_name,p.script_group];})).toEqual([
      ["uncaught_error","TypeError","app_bundle"],
      ["script_error","none","empty"],
    ]);
    expect(JSON.stringify(events)).not.toMatch(/secret|example\.com|Cannot read|index-Ab12/);
  });
  it("allows the copy action for the fallback event and still drops free text", async () => {
    const {analyticsParams} = await import("./analytics");
    expect(analyticsParams({action:"copy",result:"success",url:"https://winegis.com/?x=1"})).toEqual({action:"copy",result:"success"});
    expect(analyticsParams({error_name:"Bogus",script_group:"app_bundle"})).toEqual({script_group:"app_bundle"});
  });
  it("does not report the benign ResizeObserver notice and does not count it toward the page cap", async () => {
    vi.stubEnv("DEV",false); vi.stubEnv("VITE_GA_ID","G-TEST");
    const listeners: Record<string, (event?: object) => void> = {};
    const win = {dataLayer: [] as unknown[],addEventListener:(n:string,f:(event?: object)=>void)=>{listeners[n]=f;}};
    vi.stubGlobal("window",win);
    vi.stubGlobal("location",{hostname:"winegis.com",href:"https://winegis.com/",search:""});
    vi.stubGlobal("navigator",{language:"en"});
    vi.stubGlobal("document",{referrer:"",head:{appendChild:vi.fn()},querySelector:()=>null,createElement:()=>({dataset:{}})});
    vi.resetModules();
    const {initAnalytics}=await import("./analytics");
    initAnalytics();
    for (let i=0;i<20;i++) listeners.error?.({message:"ResizeObserver loop completed with undelivered notifications."});
    listeners.error?.({message:"ResizeObserver loop limit exceeded"});
    listeners.error?.({message:"Uncaught TypeError: x is not a function",error:new TypeError("x is not a function")});
    const events=win.dataLayer.map(x=>Array.from(x as ArrayLike<unknown>)).filter(c=>c[0]==="event"&&c[1]==="exception");
    expect(events.map(c=>(c[2] as {error_code:string}).error_code)).toEqual(["uncaught_error"]);
  });
});
