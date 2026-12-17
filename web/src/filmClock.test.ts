import {expect, it} from 'vitest';
import {nextFilmFrame} from './filmRecording';

it('samples 30 distinct slots per second without drifting at display refresh rates',()=>{
  for(const hz of [60, 120, 144]){
    let due=0;
    const frames:number[]=[];
    for(let i=0;i<hz;i++){
      const now=i*1000/hz;
      const next=nextFilmFrame(due,now);
      if(next!==due)frames.push(now);
      due=next;
    }
    expect(frames).toHaveLength(30);
    frames.forEach((time,i)=>expect(Math.abs(time-i*1000/30)).toBeLessThanOrEqual(1000/hz+0.001));
  }
});

it('skips missed slots and never catches up with back-to-back copies',()=>{
  for(const late of [99,100,106,2000]){
    const next=nextFilmFrame(0,late);
    expect(next).toBeGreaterThan(late+16);
    expect(nextFilmFrame(next,late+8)).toBe(next);
    expect(nextFilmFrame(next,next)).toBeGreaterThan(next);
  }
});
