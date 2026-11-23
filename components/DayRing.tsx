import type { Block, Log } from '@/lib/types';
import { dateKey, stats } from '@/lib/engine';

export default function DayRing({ blocks, log, currentId }: {
  blocks: Block[]; log: Log; currentId?: string;
}) {
  const sorted = [...blocks].sort((a, b) => a.time.localeCompare(b.time));
  const n = sorted.length || 1;
  const r = 78, c = 100, gap = n > 1 ? 4 : 0, seg = 360 / n;
  const today = log[dateKey(new Date())] ?? {};
  const pt = (a: number): [number, number] => {
    const t = ((a - 90) * Math.PI) / 180;
    return [c + r * Math.cos(t), c + r * Math.sin(t)];
  };
  const s = stats(blocks, log);

  return (
    <svg viewBox="0 0 200 200" className="mx-auto h-52 w-52" role="img"
         aria-label={`${s.done} of ${s.total} done today`}>
      {sorted.map((b, i) => {
        const a1 = i * seg + gap / 2, a2 = (i + 1) * seg - gap / 2;
        const [x1, y1] = pt(a1), [x2, y2] = pt(a2);
        const st = today[b.id];
        const color = st === 'done' ? '#e8960c' : st === 'skip' ? '#b4372b' : '#e3def0';
        return (
          <path key={b.id}
            d={`M${x1} ${y1} A${r} ${r} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${x2} ${y2}`}
            fill="none" stroke={color}
            strokeWidth={b.id === currentId ? 18 : 14} strokeLinecap="round" />
        );
      })}
      <text x="100" y="104" textAnchor="middle" fontSize="38" fontWeight="700" fill="currentColor">
        {s.done}/{s.total}
      </text>
      <text x="100" y="126" textAnchor="middle" fontSize="13" fill="#645d82">done today</text>
    </svg>
  );
}