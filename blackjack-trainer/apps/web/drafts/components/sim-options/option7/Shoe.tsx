'use client';

import { useRef, useState } from 'react';
import { LIMITS } from '../../../lib/sim';
import type { Rules } from '@bj/engine';
import s from './casino.module.css';

interface Props {
  rules: Rules;
  locked: boolean;
  running: boolean;
  onChange: (patch: Partial<Rules>) => void;
}

// Geometry of the card window inside the shoe (viewBox units). Cards are dealt from the left (the shoe's mouth).
const X0 = 52;
const X1 = 300;
const W = X1 - X0;
const PRESETS = [0.5, 0.67, 0.75, 0.8];

const clampPen = (p: number) => Math.min(LIMITS.penetration.max, Math.max(LIMITS.penetration.min, Math.round(p * 100) / 100));

/** The dealing shoe: the cut card sits at the penetration point; drag it (or use the arrow keys) to change it. */
export function Shoe({ rules, locked, running, onChange }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);
  const pen = rules.penetration;
  const cutX = X0 + pen * W;
  const totalCards = rules.decks * 52;
  const dealtDecks = rules.decks * pen;

  const fromPointer = (clientX: number) => {
    const el = svg.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * 340;
    onChange({ penetration: clampPen((x - X0) / W) });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (locked) return;
    const step = e.key === 'PageUp' || e.key === 'PageDown' ? 0.05 : 0.01;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp') onChange({ penetration: clampPen(pen + step) });
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown') onChange({ penetration: clampPen(pen - step) });
    else if (e.key === 'Home') onChange({ penetration: LIMITS.penetration.min });
    else if (e.key === 'End') onChange({ penetration: LIMITS.penetration.max });
    else return;
    e.preventDefault();
  };

  // Card edges seen from the side: one stroke per few cards so the stack reads as a shoe full of cards.
  const edges: number[] = [];
  const strokes = Math.min(totalCards, 110);
  for (let i = 0; i < strokes; i++) edges.push(X0 + 2 + ((W - 4) * i) / (strokes - 1));

  return (
    <div className={s.shoeBox}>
      <div className={s.feltLabel}>Shoe &amp; cut card</div>
      <svg
        ref={svg}
        className={`${s.shoeSvg} ${locked ? s.isLocked : ''} ${dragging ? s.isDragging : ''}`}
        viewBox="0 0 340 150"
        role="group"
        aria-label={`${rules.decks}-deck shoe, cut card at ${Math.round(pen * 100)}% penetration`}
        onPointerDown={(e) => {
          if (locked) return;
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setDragging(true);
          fromPointer(e.clientX);
        }}
        onPointerMove={(e) => dragging && fromPointer(e.clientX)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
      >
        <defs>
          <linearGradient id="o7-shoe-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3a2a1d" />
            <stop offset="1" stopColor="#1e150e" />
          </linearGradient>
          <clipPath id="o7-shoe-window">
            <rect x={X0} y={44} width={W} height={62} rx={3} />
          </clipPath>
        </defs>
        {/* Shoe body: a slanted box with an open mouth on the left. */}
        <path d="M18 34 L318 26 Q330 26 330 38 L330 118 Q330 128 318 128 L30 128 Q16 128 14 116 L8 50 Q7 36 18 34 Z" fill="url(#o7-shoe-body)" stroke="var(--gold)" strokeOpacity="0.55" strokeWidth="1.5" />
        <path d="M14 50 L40 46 L40 118 L22 120 Z" fill="#120c08" opacity="0.8" />
        <rect x={X0 - 4} y={40} width={W + 8} height={70} rx={5} fill="#0d0907" />
        <g clipPath="url(#o7-shoe-window)">
          {/* Cards in front of the cut card: dealt before the shuffle. */}
          <rect x={X0} y={44} width={cutX - X0} height={62} fill="var(--card)" />
          {/* Cards behind the cut card: never dealt. */}
          <rect x={cutX} y={44} width={X1 - cutX} height={62} fill="var(--card)" opacity="0.28" />
          {edges.map((x, i) => (
            <line key={i} x1={x} x2={x} y1={46} y2={104} stroke={x < cutX ? '#c9c2b0' : '#7a7466'} strokeWidth="0.6" />
          ))}
          {running && <rect className={s.dealSweep} x={X0} y={44} width={22} height={62} style={{ ['--sweep' as string]: `${cutX - X0 - 22}px` }} />}
        </g>
        {/* Cut card: taller than the deck, so it sticks up out of the shoe. */}
        <g
          className={s.cutCard}
          tabIndex={locked ? -1 : 0}
          role="slider"
          aria-label="Penetration (cut card position)"
          aria-valuemin={Math.round(LIMITS.penetration.min * 100)}
          aria-valuemax={Math.round(LIMITS.penetration.max * 100)}
          aria-valuenow={Math.round(pen * 100)}
          aria-valuetext={`${Math.round(pen * 100)}% of the shoe dealt before the shuffle`}
          aria-disabled={locked}
          onKeyDown={onKey}
        >
          <rect x={cutX - 12} y={4} width={24} height={140} fill="transparent" />
          <rect x={cutX - 3} y={12} width={6} height={104} rx={1.5} fill="#f2d16b" stroke="#7a5d12" strokeWidth="0.8" />
          <rect x={cutX - 9} y={6} width={18} height={14} rx={4} fill="#f2d16b" stroke="#7a5d12" strokeWidth="0.8" />
          <line x1={cutX - 4} x2={cutX + 4} y1={11} y2={11} stroke="#7a5d12" strokeWidth="1" />
          <line x1={cutX - 4} x2={cutX + 4} y1={15} y2={15} stroke="#7a5d12" strokeWidth="1" />
        </g>
        <text x={X0} y={142} className={s.shoeTick}>
          dealt from here
        </text>
        <text x={X1} y={142} textAnchor="end" className={s.shoeTick}>
          back of shoe
        </text>
      </svg>
      <div className={s.shoeReadout}>
        <span>
          <strong>{Math.round(pen * 100)}%</strong> penetration
        </span>
        <span className={s.feltMuted}>
          {dealtDecks.toFixed(dealtDecks % 1 ? 1 : 0)} of {rules.decks} decks dealt before the shuffle
        </span>
      </div>
      <div className={s.chipRow} role="group" aria-label="Penetration presets">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            className={`${s.miniChip} ${Math.round(pen * 100) === Math.round(p * 100) ? s.miniChipOn : ''}`}
            disabled={locked}
            aria-pressed={Math.round(pen * 100) === Math.round(p * 100)}
            onClick={() => onChange({ penetration: p })}
          >
            {Math.round(p * 100)}%
          </button>
        ))}
      </div>
      <div className={s.chipRow} role="group" aria-label="Decks in the shoe">
        {LIMITS.decks.map((d) => (
          <button
            key={d}
            type="button"
            className={`${s.miniChip} ${rules.decks === d ? s.miniChipOn : ''}`}
            disabled={locked}
            aria-pressed={rules.decks === d}
            onClick={() => onChange({ decks: d })}
          >
            {d} {d === 1 ? 'deck' : 'decks'}
          </button>
        ))}
      </div>
      {!locked && <p className={s.hint}>Drag the yellow cut card, or focus it and use the arrow keys.</p>}
    </div>
  );
}
