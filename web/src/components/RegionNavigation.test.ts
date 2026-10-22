import { expect, it } from "vitest";
import { regionChipsRef } from "./RegionNavigation";

function strip(width = 300, content = 1000) {
 const node = Object.assign(new EventTarget(), { clientWidth: width, scrollWidth: content, scrollLeft: 0 });
 const cleanup = regionChipsRef(node as unknown as HTMLElement);
 const wheel = (x: number, y: number, mode = 0, ctrl = false) => {
  const event = Object.assign(new Event("wheel", { cancelable: true }), { deltaX: x, deltaY: y, deltaMode: mode, ctrlKey: ctrl });
  node.dispatchEvent(event);
  return event;
 };
 return { node, wheel, cleanup };
}
it("scrolls both ways with a vertical mouse wheel and cancels the default", () => {
 const {node,wheel} = strip();
 expect(wheel(0, 120).defaultPrevented).toBe(true); expect(node.scrollLeft).toBe(120);
 wheel(0, -80); expect(node.scrollLeft).toBe(40);
 wheel(0, 2000); expect(node.scrollLeft).toBe(700);
 wheel(0, -2000); expect(node.scrollLeft).toBe(0);
});
it("preserves horizontal trackpad direction without adding the diagonal delta", () => {
 const {node,wheel} = strip();
 wheel(90, 30); expect(node.scrollLeft).toBe(90);
 wheel(-40, 5); expect(node.scrollLeft).toBe(50);
});
it("handles line and page wheels", () => {
 const {node,wheel} = strip();
 wheel(0, 3, 1); expect(node.scrollLeft).toBe(48);
 wheel(0, 1, 2); expect(node.scrollLeft).toBe(348);
});
it("does not intercept a fitting/mobile menu, pinch zoom or a removed listener", () => {
 const fitting=strip(300,300); expect(fitting.wheel(0,100).defaultPrevented).toBe(false);
 const {node,wheel,cleanup}=strip();
 expect(wheel(0,100,0,true).defaultPrevented).toBe(false);
 expect(wheel(0,0).defaultPrevented).toBe(false); expect(node.scrollLeft).toBe(0);
 cleanup?.(); expect(wheel(0,100).defaultPrevented).toBe(false); expect(node.scrollLeft).toBe(0);
});
