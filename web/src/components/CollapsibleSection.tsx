import type { ReactNode } from "react";
import { translate, useLocale } from "../locale";
import { trackSectionOpen, type SectionName } from "../sectionTrack";

/**
 * Folded panel section with a two-line preview and a "Show more" cue.
 * Stays closed by default so a tap still fires content_section_open.
 */
export function CollapsibleSection({ section, title, preview, children, className }: {
  section: SectionName;
  title: ReactNode;
  preview: string;
  children: ReactNode;
  className?: string;
}) {
  useLocale();
  const classes = ["section-fold", className].filter(Boolean).join(" ");
  return (
    <details className={classes} onToggle={trackSectionOpen(section)}>
      <summary>
        <span className="section-summary-main">
          <span className="section-summary-title">{title}</span>
          <span className="section-cta">{translate("더 보기")}</span>
        </span>
        <span className="section-preview">{translate(preview)}</span>
      </summary>
      {children}
    </details>
  );
}
