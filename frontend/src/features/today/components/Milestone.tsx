/** Duolingo-style milestone on the Hôm nay road: a round raised button whose colour says where the learner is. */
export type MilestoneState = 'done' | 'here' | 'next' | 'ahead';

const LOOK: Record<MilestoneState, { face: string; lip: string; ink: string }> = {
  done: { face: '#ffc83d', lip: '#d99a00', ink: '#6b4a00' },
  here: { face: '#46b35a', lip: '#2f8a42', ink: '#fff' },
  next: { face: '#eef0ec', lip: '#c9cec6', ink: '#2f8a42' },
  ahead: { face: '#eceeea', lip: '#cfd3cc', ink: '#9aa39d' }
};

/** `date` is a projected "~dd/mm". The current stop is just bigger and green: Sóc stands on it, no ring or tag. */
export function Milestone({ x, y, r, state, text, date }: {
  x: number; y: number; r: number; state: MilestoneState; text: string; date?: string;
}) {
  const look = LOOK[state];
  const lip = r * .2;
  const fs = r * (text.length > 3 ? .62 : .72);
  return (
    <g>
      <ellipse cx={x} cy={y + r + lip * .6} rx={r * .95} ry={r * .22} fill="#000" opacity=".1" />
      <circle cx={x} cy={y + lip} r={r} fill={look.lip} />
      <circle cx={x} cy={y} r={r} fill={look.face} stroke={state === 'next' ? '#7fd890' : 'none'} strokeWidth={state === 'next' ? r * .09 : 0} />
      <ellipse cx={x - r * .32} cy={y - r * .45} rx={r * .34} ry={r * .14} fill="#fff" opacity={state === 'ahead' || state === 'next' ? .7 : .35} />
      <text x={x} y={y + fs * .36} textAnchor="middle" fontWeight="900" fontSize={fs} fill={look.ink}>{text}</text>
      {state === 'done' && <g>
        <circle cx={x + r * .72} cy={y - r * .72} r={r * .34} fill="#46b35a" stroke="#fff" strokeWidth={r * .08} />
        <path d={`M${x + r * .56} ${y - r * .72} l${r * .12} ${r * .13} l${r * .22} -${r * .26}`} fill="none" stroke="#fff"
          strokeWidth={r * .09} strokeLinecap="round" strokeLinejoin="round" />
      </g>}
      {date && state !== 'done' && state !== 'here' && <text x={x} y={y + r + lip + r * .62} textAnchor="middle" fontWeight="800" fontSize={r * .4}
        fill={state === 'next' ? '#2f8a42' : '#9aa39d'} paintOrder="stroke" stroke="#fff8ec" strokeWidth="3">{date}</text>}
    </g>
  );
}
