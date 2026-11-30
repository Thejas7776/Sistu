'use client';

import { useRef, useState } from 'react';
import type { Block, Log } from '@/lib/types';
import { dateKey, fmt, toMin } from '@/lib/engine';
import { vibrate } from '@/lib/feedback';

const C = 180;
const R = 128;
const CIRC = 2 * Math.PI * R;
const GLYPH: Record<Block['kind'], string> = { health: '♥', work: '▣', study: '✎', life: '✦' };
const KIND_LABEL: Record<Block['kind'], string> = { health: 'Health', work: 'Work', study: 'Study', life: 'Personal' };
const LEVELS = ['Starter', 'Mover', 'Steady', 'Focused', 'Unstoppable'];

function point(min: number, r: number): [number, number] {
  const a = (min / 1440) * Math.PI * 2 - Math.PI / 2;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

function untilText(diff: number) {
  if (diff <= 0) return 'Due now';
  if (diff < 60) return `In ${diff} min`;
  return `In ${Math.floor(diff / 60)}h ${diff % 60}m`;
}

function toTime(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

const css = `
.schedule-tools { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
.orbit-toggle { display: inline-flex; padding: 3px; border: 1px solid var(--line); border-radius: 10px; background: #edf2ef; }
.orbit-toggle button { min-height: 30px; padding: 0 12px; border: 0; border-radius: 7px; background: transparent; color: #666b80; font-size: 12px; font-weight: 700; cursor: pointer; }
.orbit-toggle button.on { background: var(--purple-dark); color: #fff; }

.orbit { display: grid; gap: 14px; }
.orbit-level { display: grid; gap: 6px; padding: 10px 12px; border-radius: 12px; background: #f3f7f4; }
.orbit-level-row { display: flex; justify-content: space-between; gap: 10px; color: var(--muted); font-size: 12px; }
.orbit-level-row b { color: var(--ink); font-size: 13px; }
.orbit-xp-track { height: 6px; overflow: hidden; border-radius: 99px; background: #dce6e2; }
.orbit-xp-track span { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--purple), #8bd36f); transition: width .6s ease; }

.orbit-stage { position: relative; width: min(100%, 380px); margin: 0 auto; aspect-ratio: 1; }
.orbit-stage svg { display: block; width: 100%; height: 100%; overflow: visible; }
.orbit-center { position: absolute; inset: 0; display: grid; place-content: center; gap: 2px; text-align: center; pointer-events: none; }
.orbit-clock { color: var(--ink); font-size: clamp(26px, 8vw, 36px); font-weight: 760; letter-spacing: -.04em; font-variant-numeric: tabular-nums; }
.orbit-sub { color: var(--muted); font-size: 12px; }
.orbit-count { margin-top: 6px; color: var(--purple); font-size: 13px; font-weight: 700; }

.orbit-track { fill: none; stroke: var(--line); stroke-width: 10; }
.orbit-elapsed { fill: none; stroke: var(--purple); stroke-width: 10; stroke-linecap: round; opacity: .9; }
.orbit-tick { stroke: #b9c9c4; stroke-width: 1.5; }
.orbit-hour { fill: var(--muted); font-size: 11px; font-weight: 700; }
.orbit-hand { stroke: var(--ink); stroke-width: 2; stroke-linecap: round; opacity: .5; }
.orbit-now { fill: var(--mint); stroke: var(--purple-dark); stroke-width: 3; }
.orbit-pulse { fill: none; stroke: var(--purple); stroke-width: 2; transform-box: fill-box; transform-origin: center; animation: orbit-pulse 2s ease-out infinite; }
@keyframes orbit-pulse { 0% { transform: scale(.6); opacity: .9; } 100% { transform: scale(2.4); opacity: 0; } }

.orbit-node { cursor: pointer; outline: none; }
.orbit-dot { stroke-width: 3; transform-box: fill-box; transform-origin: center; transition: transform .2s ease, fill .2s ease; }
.orbit-node:hover .orbit-dot, .orbit-node:focus-visible .orbit-dot { transform: scale(1.15); }
.orbit-node.upcoming .orbit-dot { fill: #fff; stroke: var(--purple); }
.orbit-node.overdue .orbit-dot { fill: #fff4d6; stroke: #e0a21f; }
.orbit-node.done .orbit-dot { fill: var(--purple); stroke: var(--purple); }
.orbit-node.skip .orbit-dot { fill: #e4ebe8; stroke: #c3d0cb; }
.orbit-glyph { fill: var(--purple-dark); font-size: 13px; pointer-events: none; }
.orbit-node.done .orbit-glyph { fill: #fff; }
.orbit-halo { fill: none; stroke: var(--purple); stroke-width: 2; stroke-dasharray: 3 4; opacity: .75; }

.orbit-card { display: grid; gap: 8px; padding: 16px; border: 1px solid var(--line); border-radius: 16px; background: #fff; }
.orbit-card-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: var(--muted); font-size: 12px; }
.orbit-card h3 { margin: 0; color: var(--ink); font-size: 20px; letter-spacing: -.03em; }
.orbit-card p { margin: 0; color: var(--muted); font-size: 13px; }
.orbit-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.orbit-actions button { min-height: 40px; padding: 0 16px; border: 1px solid var(--line); border-radius: 11px; background: #f3f7f4; color: var(--purple-dark); font-size: 13px; font-weight: 700; cursor: pointer; }
.orbit-actions button.primary { border-color: var(--purple-dark); background: var(--purple-dark); color: #fff; }
.orbit-actions button:disabled { opacity: .5; cursor: default; }

@media (prefers-reduced-motion: reduce) { .orbit-pulse { animation: none; opacity: 0; } .orbit-xp-track span, .orbit-dot { transition: none; } }
`;

export type OrbitView = 'orbit' | 'list';

export function OrbitToggle({ value, onChange }: { value: OrbitView; onChange: (view: OrbitView) => void }) {
  return (
    <div className="orbit-toggle" role="group" aria-label="Choose plan view">
      <style>{css}</style>
      <button type="button" className={value === 'orbit' ? 'on' : ''} aria-pressed={value === 'orbit'} onClick={() => onChange('orbit')}>Orbit</button>
      <button type="button" className={value === 'list' ? 'on' : ''} aria-pressed={value === 'list'} onClick={() => onChange('list')}>List</button>
    </div>
  );
}

export default function DayOrbit({ blocks, log, now, currentId, onDone, onSkip, onMove }: {
  blocks: Block[];
  log: Log;
  now: Date;
  currentId?: string;
  onDone: (id: string) => void;
  onSkip: (block: Block) => void;
  onMove?: (id: string, time: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; minute: number } | null>(null);
  const moved = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const sorted = [...blocks].sort((a, b) => toMin(a.time) - toMin(b.time));
  const today = log[dateKey(now)] ?? {};
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const doneCount = sorted.filter((b) => today[b.id] === 'done').length;

  const xp = Object.values(log).reduce((total, day) => total + Object.values(day).filter((s) => s === 'done').length, 0) * 10;
  const level = Math.floor(xp / 100) + 1;
  const intoLevel = xp % 100;
  const levelName = LEVELS[Math.min(level - 1, LEVELS.length - 1)];

  const active = sorted.find((b) => b.id === selectedId) ?? sorted.find((b) => b.id === currentId) ?? sorted[0];
  if (!active) return null;

  type NodeState = 'done' | 'skip' | 'overdue' | 'upcoming';
  const nodes: { block: Block; minute: number; x: number; y: number; state: NodeState }[] = [];
  let lastMin = -999;
  let inner = false;
  for (const block of sorted) {
    const minute = drag?.id === block.id ? drag.minute : toMin(block.time);
    inner = minute - lastMin < 40 ? !inner : false;
    lastMin = minute;
    const [x, y] = point(minute, inner ? R - 34 : R);
    const status = today[block.id];
    const state: NodeState = status === 'done' ? 'done' : status === 'skip' ? 'skip' : minute < nowMin ? 'overdue' : 'upcoming';
    nodes.push({ block, minute, x, y, state });
  }

  const [handX, handY] = point(nowMin, R - 20);
  const [ringX, ringY] = point(nowMin, R);
  const activeNode = nodes.find((n) => n.block.id === active.id)!;
  const diff = activeNode.minute - nowMin;

  return (
    <div className="orbit">
      <style>{css}</style>

      <div className="orbit-level">
        <div className="orbit-level-row"><b>Level {level} · {levelName}</b><span>{xp} XP</span></div>
        <div className="orbit-xp-track" role="progressbar" aria-label="Progress to next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={intoLevel}><span style={{ width: `${intoLevel}%` }} /></div>
        <div className="orbit-level-row"><span>{100 - intoLevel} XP to level {level + 1}</span><span>+10 XP per task</span></div>
      </div>

      <div className="orbit-stage">
        <svg ref={svgRef} viewBox="0 0 360 360" role="group" aria-label="Your 24 hour day as a circle">
          <circle className="orbit-track" cx={C} cy={C} r={R} />
          <circle
            className="orbit-elapsed" cx={C} cy={C} r={R}
            strokeDasharray={`${(nowMin / 1440) * CIRC} ${CIRC}`}
            transform={`rotate(-90 ${C} ${C})`}
          />

          {Array.from({ length: 24 }, (_, h) => {
            const [x1, y1] = point(h * 60, R + 12);
            const [x2, y2] = point(h * 60, R + (h % 6 === 0 ? 21 : 16));
            return <line key={h} className="orbit-tick" x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
          {([[0, '12a'], [360, '6a'], [720, '12p'], [1080, '6p']] as const).map(([m, label]) => {
            const [x, y] = point(m, R + 34);
            return <text key={label} className="orbit-hour" x={x} y={y} dy={4} textAnchor="middle">{label}</text>;
          })}

          <line className="orbit-hand" x1={C} y1={C} x2={handX} y2={handY} />
          <circle className="orbit-pulse" cx={ringX} cy={ringY} r={8} />
          <circle className="orbit-now" cx={ringX} cy={ringY} r={7} />

          {nodes.map(({ block, x, y, state }) => {
            const isActive = block.id === active.id;
            const select = () => setSelectedId(block.id);
            return (
              <g
                key={block.id}
                className={`orbit-node ${state}`}
                role="button"
                tabIndex={0}
                aria-label={`${block.title} at ${fmt(block.time)}, ${state === 'upcoming' ? 'planned' : state}`}
                onPointerDown={(event) => {
                  moved.current = false;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDrag({ id: block.id, minute: toMin(block.time) });
                }}
                onPointerMove={(event) => {
                  if (!drag || drag.id !== block.id || !svgRef.current) return;
                  const rect = svgRef.current.getBoundingClientRect();
                  const px = ((event.clientX - rect.left) / rect.width) * 360 - C;
                  const py = ((event.clientY - rect.top) / rect.height) * 360 - C;
                  if (Math.hypot(px, py) < 30) return;
                  let m = Math.round(((Math.atan2(py, px) + Math.PI / 2) / (Math.PI * 2)) * 288) * 5;
                  m = ((m % 1440) + 1440) % 1440;
                  if (m !== drag.minute) { moved.current = true; vibrate(6); setDrag({ id: block.id, minute: m }); }
                }}
                onPointerUp={() => {
                  select();
                  if (drag?.id === block.id && moved.current && onMove) onMove(block.id, toTime(drag.minute));
                  setDrag(null);
                }}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); } }}
              >
                <circle cx={x} cy={y} r={22} fill="transparent" />
                {isActive && <circle className="orbit-halo" cx={x} cy={y} r={20} />}
                <circle className="orbit-dot" cx={x} cy={y} r={14} />
                <text className="orbit-glyph" x={x} y={y} dy={5} textAnchor="middle">{state === 'done' ? '✓' : state === 'skip' ? '–' : GLYPH[block.kind]}</text>
              </g>
            );
          })}
        </svg>

        <div className="orbit-center">
          <span className="orbit-clock">{fmt(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`)}</span>
          <span className="orbit-sub">{now.toLocaleDateString(undefined, { weekday: 'long' })}</span>
          <span className="orbit-count">{doneCount} of {sorted.length} done</span>
        </div>
      </div>

      <p className="orbit-hint">Drag a dot around the ring to change its time</p>

      <div className="orbit-card" aria-live="polite">
        <div className="orbit-card-top">
          <span>{KIND_LABEL[active.kind]}{active.len ? ` · ${active.len}` : ''}</span>
          <span>{fmt(toTime(activeNode.minute))}</span>
        </div>
        <h3>{active.title}</h3>
        <p>
          {activeNode.state === 'done' ? 'Done ✓  +10 XP earned'
            : activeNode.state === 'skip' ? 'Skipped today'
            : activeNode.state === 'overdue' ? 'Past its time. You can still do it now.'
            : untilText(diff)}
        </p>
        <div className="orbit-actions">
          <button type="button" className="primary" disabled={activeNode.state === 'done'} onClick={() => onDone(active.id)}>✓ Mark done</button>
          <button type="button" disabled={activeNode.state === 'done' || activeNode.state === 'skip'} onClick={() => onSkip(active)}>Skip</button>
        </div>
      </div>
    </div>
  );
}