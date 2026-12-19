import { text, translate, useLocale } from "../locale";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BRAND } from "../brand";
import { track } from "../analytics";

import { markGuideSeen } from "./coachState";

// Kept here so the tour and its guards are importable from one place.
export { GUIDE_KEY, guideSeen, showCoach } from "./coachState";

interface Step {
  id: string;
  /** CSS selector of the element to light up; none: a centred card */
  target?: string;
  mobileTarget?: string;
  title: string;
  body: string;
}

export const STEPS: Step[] = [
  {
    id: "welcome",
    title: `${BRAND.name}에 오신 것을 환영합니다`,
    body: "프랑스와 미국의 와인 산지·밭·생산자를 지도에서 탐색합니다. 산지별로 제공되는 지형과 콘텐츠를 살펴보는 1분짜리 안내를 시작할까요?",
  },
  {
    id: "search",
    target: ".search",
    title: "검색과 라벨 읽기",
    body: "밭·마을·생산자·와인을 한글이나 원어로 찾습니다. 예: Musigny, Hirsch. 와인 라벨 문구를 넣어 연결된 정보를 찾아볼 수도 있습니다.",
  },
  {
    id: "regions",
    target: ".region-chips",
    mobileTarget: ".region-explore",
    title: "산지와 바로가기",
    body: "지역 탐색에서 현재 산지의 마을과 밭을 검색하거나, 모든 산지에서 다른 산지로 이동하세요. 다른 산지의 지도 정보도 그대로 보입니다.",
  },
  {
    id: "stories",
    target: ".story-entry",
    mobileTarget: ".search-menu",
    title: "투어와 역사",
    body: "그랑 크뤼 투어와 역사 연표는 산지 줄 앞에 있습니다. 휴대폰에서는 검색창 왼쪽 메뉴에 있습니다. 부르고뉴 밭이나 마을 상세 위쪽의 「이어서 보기」에서도 열 수 있습니다.",
  },
  {
    id: "details",
    title: "밭을 눌러 보세요",
    body: "지도에서 밭이나 생산자를 누르면 상세가 열립니다. 산지와 자료에 따라 등급, 지형, 연결된 뀌베 등을 보여줍니다. 미국 밭의 ≈는 추정 대표점, 빈 원은 위치 미확인 후보입니다.",
  },
  {
    id: "layers",
    target: ".layer-tile",
    title: "레이어",
    body: "배경(위성·지도)을 바꾸고 리외디, 토양, 하천, 도멘 위치를 겹쳐 봅니다. 경사와 향 분석도 여기 있습니다.",
  },
  {
    id: "terrain",
    target: ".terrain-ctrl",
    title: "3D와 단면",
    body: "3D로 지형을 살펴봅니다. 단면은 지원 산지에서만 사용할 수 있으며 미국 산지는 3D 고도만 지원합니다. Ctrl+끌기나 오른쪽 버튼 끌기로 돌리고 기울입니다.",
  },
  {
    id: "image",
    target: ".export-ctrl",
    mobileTarget: ".creation-toggle",
    title: "사진 저장",
    body: "이미지 내보내기로 영역과 비율을 정해 PNG로 저장합니다. 휴대폰은 사진 앱에 저장을 눌러 공유창을 이용합니다.",
  },
  {
    id: "scenes",
    target: ".scene-ctrl",
    mobileTarget: ".creation-toggle",
    title: "장면 저장과 공유",
    body: "장면 저장·공유로 현재 지도 구도를 보관함에 저장하거나 링크를 복사합니다. 장면과 폴더는 이 브라우저에만 저장됩니다.",
  },
  {
    id: "video",
    target: ".film-ctrl",
    mobileTarget: ".creation-toggle",
    title: "영상 제작",
    body: "촬영하기에서 현재 화면이나 저장 장면을 추가하고 시간·회전·순서를 조절합니다. 미리보기 후 MP4로 저장하며, 휴대폰은 영상 생성 뒤 공유창에서 저장합니다.",
  },
  {
    id: "help",
    target: ".help-btn",
    mobileTarget: ".search-menu",
    title: "언제든 다시",
    body: "이 ? 버튼에서 둘러보기 안내를 다시 보고, 사용 가이드·소개·문의 페이지로 갈 수 있습니다.",
  },
];

interface Props {
  narrow: boolean;
  onClose: () => void;
}

type Rect = { x: number; y: number; w: number; h: number };
const PAD = 6;

/** Spotlight tour over the live UI. Esc or 건너뛰기 ends it at any step. */
export function Coach({ narrow, onClose }: Props) {
  useLocale();
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const step = STEPS[i];
  const target = narrow ? step.mobileTarget ?? step.target : step.target;
  const above = narrow && rect && rect.y + rect.h / 2 > window.innerHeight / 2;
  const last = i === STEPS.length - 1;
  const seenStep = useRef<string | null>(null);
  useEffect(() => {
    if (seenStep.current === step.id) return;
    seenStep.current = step.id;
    track("guide_step", { guide_step: step.id, step: i + 1, steps: STEPS.length });
  }, [i, step.id]);

  const finish = useCallback(() => {
    track("guide_close", { guide_step: step.id, result: last ? "completed" : "dismissed", step: i + 1, steps: STEPS.length });
    markGuideSeen();
    onClose();
  }, [onClose, i, step.id, last]);

  // the lit element (it can move: resize, chips wrapping)
  useLayoutEffect(() => {
    const measure = () => {
      const el = target ? document.querySelector(target) : null;
      const r = el?.getBoundingClientRect();
      const next = r && r.width > 0 ? { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 } : null;
      // The poll below runs while the map renders: keep the same state object when nothing moved, so it costs no re-render.
      setRect((prev) => (prev === next || (prev && next && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h) ? prev : next));
    };
    measure();
    window.addEventListener("resize", measure);
    const t = window.setInterval(measure, 500);
    return () => {
      window.removeEventListener("resize", measure);
      window.clearInterval(t);
    };
  }, [target]);

  // card next to the lit element, kept on screen
  useLayoutEffect(() => {
    const card = tip.current;
    if (!card) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!rect || vw <= 720) {
      setPos(null); // centred (desktop) or bottom sheet (phone), via CSS
      return;
    }
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const below = rect.y + rect.h + 10;
    const top = below + ch < vh - 8 ? below : Math.max(8, rect.y - ch - 10);
    const left = Math.min(Math.max(8, rect.x), vw - cw - 8);
    setPos({ left, top });
  }, [rect, i]);

  useEffect(() => tip.current?.focus(), [i]);

  // keys win over the map and the app (capture, stop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight" && !last) setI((n) => n + 1);
      else if (e.key === "ArrowLeft" && i > 0) setI((n) => n - 1);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [finish, i, last]);

  return (
    <div className="coach" role="presentation" onClick={e=>{if(!tip.current?.contains(e.target as Node))finish();}}>
      {text(rect ? (
        <div className="coach-hole" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} aria-hidden />
      ) : (
        <div className="coach-dim" aria-hidden />
      ))}
      <div
        ref={tip}
        className={`coach-tip${pos ? "" : " centred"}${above ? " above" : ""}`}
        style={pos ?? undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="coach-title"
        aria-describedby="coach-body"
        tabIndex={-1}
      >
        {text(i > 0 && (
          <p className="coach-count">
            {text(i)} / {text(STEPS.length - 1)}
          </p>
        ))}
        <h2 id="coach-title">{text(step.title)}</h2>
        <p id="coach-body">
          {target === ".creation-toggle" && translate("오른쪽 ⋯ 버튼을 누르세요. ")}
          {narrow && step.id === "help" ? translate("검색창 왼쪽 메뉴에서 도움말을 열면 이 안내를 다시 보거나 사용 가이드, 소개, 문의 페이지로 갈 수 있습니다.") : text(step.body)}
        </p>
        {text(i === 0 && <p className="muted">{narrow ? translate("검색창 왼쪽 메뉴의 도움말에서 다시 볼 수 있습니다.") : translate("언제든 오른쪽 위 ? 버튼에서 다시 볼 수 있습니다.")}</p>)}
        <div className="coach-actions">
          <button className="btn" onClick={finish}>
            {text(last ? "닫기" : "건너뛰기")}
          </button>
          <span>
            {text(i > 0 && (
              <button className="btn" onClick={() => setI(i - 1)}>{translate(" 이전 ")}</button>
            ))}
            <button className="btn primary" onClick={() => (last ? finish() : setI(i + 1))}>
              {text(i === 0 ? "안내 시작" : last ? "시작하기" : "다음")}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
