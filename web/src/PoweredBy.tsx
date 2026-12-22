/** Watermark of standard embeds. It links to the business page so embed visitors can find the plans. */
export const POWERED_BY_URL = "https://winegis.com/business?utm_source=embed&utm_medium=watermark";

export function PoweredBy({ className }: { className?: string }) {
  return <a className={className} href={POWERED_BY_URL} target="_blank" rel="noopener">Powered by WineGIS</a>;
}
