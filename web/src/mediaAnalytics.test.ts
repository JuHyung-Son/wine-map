import {afterEach,expect,it,vi} from 'vitest';
vi.mock('./analytics',()=>({track:vi.fn()}));
import {track} from './analytics';
import {downloadMedia,shareMedia} from './mediaSave';
afterEach(()=>{vi.clearAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});
it('only reports share API resolution, without file names or contents',async()=>{
 vi.stubGlobal('navigator',{share:vi.fn().mockResolvedValue(undefined)});
 await shareMedia(new File(['private data'],'private@example.com.png',{type:'image/png'}));
 expect(vi.mocked(track).mock.calls).toEqual([
  ['media_export',{action:'export',media_type:'image',export_method:'share',result:'start'}],
  ['media_export',{action:'export',media_type:'image',export_method:'share',result:'share_resolved'}],
 ]);
});
it.each([['AbortError','cancelled'],['NotAllowedError','error']])('classifies %s without reporting success or raw errors',async(name,result)=>{
 vi.stubGlobal('navigator',{share:vi.fn().mockRejectedValue(new DOMException('private secret',name))});
 await expect(shareMedia(new File(['secret'],'secret.mp4',{type:'video/mp4'}))).rejects.toThrow();
 expect(track).toHaveBeenLastCalledWith('media_export',{action:'export',media_type:'video',export_method:'share',result,...(result==='error'?{error_code:'share_failed'}:{})});
 expect(JSON.stringify(vi.mocked(track).mock.calls)).not.toMatch(/private|secret|share_resolved/);
});
it.each([false,true])('reports only a download request or classified failure (failure=%s)',fail=>{
 vi.useFakeTimers();
 const click=vi.fn(()=>{if(fail)throw new Error('private error');});
 vi.stubGlobal('document',{createElement:()=>({click})});
 vi.stubGlobal('URL',{createObjectURL:()=> 'blob:private',revokeObjectURL:vi.fn()});
 const run=()=>downloadMedia(new File(['secret'],'private.mp4',{type:'video/mp4'}));
 if(fail)expect(run).toThrow();else run();
 expect(track).toHaveBeenCalledExactlyOnceWith('media_export',{action:'export',media_type:'video',export_method:'download',result:fail?'error':'download_requested',...(fail?{error_code:'download_failed'}:{})});
 vi.runOnlyPendingTimers();
});
