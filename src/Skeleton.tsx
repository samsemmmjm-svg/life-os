/**
 * K2: a shaped placeholder that mirrors the dashboard so the first paint does
 * not jump from a one-line spinner to a full column of cards.
 */
export function PageSkeleton({label}: {label: string}) {
  return <div className="skeleton" role="status">
    <span className="sr-only">{label}</span>
    <div className="skeleton-block skeleton-intro">
      <span/><span className="short"/>
    </div>
    <div className="skeleton-block skeleton-card">
      <span/><span className="wide"/><span/>
    </div>
    <div className="skeleton-actions"><span/><span/><span/><span/></div>
    <div className="skeleton-block skeleton-card">
      <span className="wide"/><span/><span/>
    </div>
  </div>;
}
