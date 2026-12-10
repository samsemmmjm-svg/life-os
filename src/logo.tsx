/**
 * The app mark that already lives in the header. Kept in one component so the
 * splash and the header can never drift apart — no second logo is introduced.
 */
export function BrandMark({size = 30, className}: {size?: number; className?: string}) {
  return <svg
    className={className}
    viewBox="0 0 40 40"
    width={size}
    height={size}
    fill="none"
    aria-hidden="true"
    focusable="false"
  >
    <path d="M8 26h9l5-13h10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="32" cy="26" r="2.3" fill="currentColor"/>
  </svg>;
}
