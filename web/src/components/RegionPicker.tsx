import { useLayoutEffect, useRef, useState } from "react";
import { translate, useLocale } from "../locale";
import { REGIONS, type RegionId } from "../regions";
import { regionCountry } from "../visitIntent";
import { countries, type Country } from "./drawerCountries";

interface Props {
  region: RegionId;
  overview: Country | null;
  onCountry: (country: Country) => void;
  onRegion: (region: RegionId) => void;
}

export function RegionPicker({ region, overview, onCountry, onRegion }: Props) {
  useLocale();
  const country = overview ?? countries.find(c => c.id === regionCountry(region))!;
  const [open, setOpen] = useState<"country" | "region" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const countryButton = useRef<HTMLButtonElement>(null);
  const regionButton = useRef<HTMLButtonElement>(null);
  const trigger = open === "country" ? countryButton : regionButton;

  // Position outside the horizontally scrolling chip strip's clipping area.
  useLayoutEffect(() => {
    const list = menu.current;
    const button = trigger.current;
    if (!list || !button) return;
    const place = () => {
      const rect = button.getBoundingClientRect();
      list.style.left = Math.max(8, Math.min(rect.left, innerWidth - list.offsetWidth - 8)) + "px";
      list.style.top = rect.bottom + 6 + "px";
    };
    place();
    (list.querySelector<HTMLButtonElement>('[aria-current="true"]') ?? list.querySelector("button"))?.focus();
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("resize", place);
    const strip = root.current?.parentElement;
    strip?.addEventListener("scroll", place);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("resize", place);
      strip?.removeEventListener("scroll", place);
    };
  }, [open, trigger, country]);

  const close = () => {
    setOpen(null);
    trigger.current?.focus();
  };
  const countryLabel = translate("국가 선택"), regionLabel = translate("산지 선택");
  const countryName = translate(country.label);
  const regionName = overview ? regionLabel : translate(REGIONS[region].name);
  return <div className="region-picker" ref={root} onKeyDown={e => {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const options = Array.from(menu.current?.querySelectorAll("button") ?? []);
      const index = options.indexOf(e.target as HTMLButtonElement);
      if (index < 0) setOpen(e.target === countryButton.current ? "country" : "region");
      else options[(index + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length].focus();
    }
  }}>
    <button ref={countryButton} className="chip country-trigger" aria-label={countryLabel + ", " + countryName}
      aria-expanded={open === "country"} aria-controls={open === "country" ? "region-options" : undefined}
      onClick={() => setOpen(open === "country" ? null : "country")}>{countryName}</button>
    <button ref={regionButton} className="chip region-trigger" aria-label={overview ? regionLabel : regionLabel + ", " + regionName}
      aria-expanded={open === "region"} aria-controls={open === "region" ? "region-options" : undefined}
      onClick={() => setOpen(open === "region" ? null : "region")}>{regionName}</button>
    {open && <div ref={menu} id="region-options" role="group" aria-label={open === "country" ? countryLabel : regionLabel}>
      {open === "country" ? countries.map(c =>
        <button key={c.id} aria-current={c === country} onClick={() => {
          onCountry(c);
          setOpen("region");
        }}>{translate(c.label)}</button>
      ) : country.regions.map(r =>
        <button key={r.id} aria-current={!overview && region === r.id} onClick={() => {
          close();
          onRegion(r.id);
        }}>{translate(r.name)}</button>
      )}
    </div>}
  </div>;
}
