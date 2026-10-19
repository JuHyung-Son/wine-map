import {afterEach,expect,it,vi} from 'vitest';
import {mobileMediaSave,canShareMedia} from './mediaSave';
afterEach(()=>vi.unstubAllGlobals());
it('recognizes iPhone and desktop-mode iPad without classifying desktop Mac as mobile',()=>{
 for(const [userAgent,platform,maxTouchPoints,mobile] of [['iPhone','iPhone',5,true],['Macintosh','MacIntel',5,true],['Macintosh','MacIntel',0,false]] as const){
  vi.stubGlobal('navigator',{userAgent,platform,maxTouchPoints});expect(mobileMediaSave()).toBe(mobile);
 }
});
it('requires file sharing capability, not just a share method',()=>{
 const file=new File(['test'],'test.png',{type:'image/png'});
 vi.stubGlobal('navigator',{share:vi.fn()});expect(canShareMedia(file)).toBe(false);
 const canShare=vi.fn(()=>true);vi.stubGlobal('navigator',{share:vi.fn(),canShare});
 expect(canShareMedia(file)).toBe(true);expect(canShare).toHaveBeenCalledWith({files:[file]});
});
it('keeps the photo-save UI translated',async()=>{
 const en=(await import('./locales/en.json')).default as Record<string,string>;
 const ko=(await import('./locales/ko.json')).default as Record<string,string>;
 for(const key of ['사진 앱에 저장','영상 만들기','공유창에서 비디오 저장을 선택하세요.','공유창에서 이미지 저장을 선택하세요.','공유창을 열지 못했습니다. 다시 시도해 주세요.','이 브라우저에서는 사진 앱 저장을 지원하지 않습니다. HTTPS로 접속하거나 Safari에서 열어 주세요.']){expect(en[key]).toBeTruthy();expect(ko[key]).toBeTruthy();}
});
