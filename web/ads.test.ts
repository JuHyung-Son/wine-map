import {expect,it} from 'vitest';
import plan from '../docs/ads/google-search-draft.json';
import {findGuide} from './src/pages/regionGuides';
it('keeps ad drafts within length limits and points to localized guides',()=>{
 const length=(s:string)=>[...s].reduce((n,c)=>n+(/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff01-\uff60]/u.test(c)?2:1),0);
 expect(plan.status).toBe('LOCAL_DRAFT_NOT_UPLOADED');
 expect(plan.budget).toBeNull();
 expect(plan.groups).toHaveLength(32);
 for(const group of plan.groups){
  const guide=findGuide(new URL(group.final_url).pathname);
  expect(guide?.lang).toBe(group.language);
  expect(guide?.guide.slug).toBe(group.slug);
  expect(group.keywords.length).toBeGreaterThan(0);
  expect(group.headlines.length).toBeGreaterThanOrEqual(3);
  for(const h of group.headlines)expect(length(h),h).toBeLessThanOrEqual(30);
  for(const d of group.descriptions)expect(length(d),d).toBeLessThanOrEqual(90);
 }
});
