export type EmptyArtKind = 'tasks' | 'notes' | 'habits' | 'focus' | 'search';

/**
 * K5: empty states drawn from the brand's geometry — a thin arc, a dot and the
 * same rounded stroke as the logo. Pure inline SVG: no assets, no requests.
 */
export function EmptyArt({kind}: {kind: EmptyArtKind}) {
  const stroke = {fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const};
  return <span className="empty-art" aria-hidden="true">
    <svg viewBox="0 0 120 72" role="presentation">
      <path className="art-arc" d="M14 60c8-30 40-48 78-44" opacity=".35" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 6" strokeLinecap="round"/>
      {kind === 'tasks' && <>
        <rect x="30" y="14" width="60" height="14" rx="7" {...stroke} opacity=".55"/>
        <rect x="26" y="32" width="68" height="14" rx="7" {...stroke} opacity=".8"/>
        <path d="M34 55l5 5 10-11" {...stroke}/>
        <circle className="art-dot" cx="88" cy="34" r="3.4"/>
      </>}
      {kind === 'notes' && <>
        <path d="M32 12h44l14 14v34a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z" {...stroke} opacity=".8"/>
        <path d="M76 12v10a4 4 0 0 0 4 4h10" {...stroke} opacity=".5"/>
        <path d="M38 38h34M38 48h24" {...stroke} opacity=".45"/>
        <circle className="art-dot" cx="94" cy="20" r="3.4"/>
      </>}
      {kind === 'habits' && <>
        {[0, 1, 2, 3, 4, 5, 6].map((index) => <circle key={index} cx={24 + index * 12} cy={40} r="4.6" {...stroke} opacity={index < 4 ? 0.9 : 0.35}/>)}
        <path className="art-dot-line" d="M24 40h36" {...stroke} opacity=".5"/>
        <circle className="art-dot" cx="96" cy="24" r="3.4"/>
      </>}
      {kind === 'focus' && <>
        <circle cx="60" cy="36" r="20" {...stroke} opacity=".3"/>
        <path d="M60 16a20 20 0 0 1 17 30" {...stroke}/>
        <path d="M60 36V24" {...stroke} opacity=".8"/>
        <circle className="art-dot" cx="94" cy="52" r="3.4"/>
      </>}
      {kind === 'search' && <>
        <circle cx="54" cy="32" r="17" {...stroke}/>
        <path d="M67 45l14 13" {...stroke}/>
        <path d="M46 32h16" {...stroke} opacity=".5"/>
        <circle className="art-dot" cx="94" cy="20" r="3.4"/>
      </>}
    </svg>
  </span>;
}
