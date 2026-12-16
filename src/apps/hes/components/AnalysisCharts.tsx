// ─── Small dependency-free SVG charts for the Meter Analysis page ─────────────
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PALETTE, fmtNum, fmtTick, fmtTs, type SeriesData } from '../services/analysisEngine';

/** Plot height in px – charts stay short; only the width follows the card. */
const CHART_H = 168;
const M = { l: 44, r: 10, t: 8, b: 22 };

/** Width of an element, kept up to date with ResizeObserver. */
function useWidth(): [React.RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(520);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(Math.max(240, Math.floor(el.clientWidth)));
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const CSS = `
.ma-chart text { fill: var(--text2, #64748b); font-size: 10px; font-family: inherit; }
.ma-chart .ma-grid { stroke: var(--border, #e2e8f0); stroke-width: 1; }
.ma-legend { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 4px; }
.ma-chip { display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; padding: 1px 8px; border-radius: 20px;
  border: 1px solid var(--border, #e2e8f0); background: transparent; color: var(--text2, #64748b); cursor: pointer; font-family: inherit; }
.ma-chip[aria-pressed="false"] { opacity: .45; text-decoration: line-through; }
.ma-chip i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
`;

/** Round axis ticks (e.g. 0, 50, 100, 150) that cover [min, max]. */
function niceScale(min: number, max: number, count = 5) {
  if (min === max) { max = min + (min === 0 ? 1 : Math.abs(min) * 0.1); min -= (max - min) * 0.1; }
  const step0 = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const norm = step0 / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return { lo, hi, ticks };
}

// ── Trend chart (line or grouped bars) ────────────────────────────────────────

export function TrendChart({
  xs, xLabels, xIsTime, spanMs, series, kind,
}: {
  xs: number[];
  xLabels: string[] | null;
  xIsTime: boolean;
  spanMs: number;
  series: SeriesData[];
  kind: 'line' | 'bar';
}) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [boxRef, W] = useWidth();
  const H = CHART_H;
  const IW = W - M.l - M.r;
  const IH = H - M.t - M.b;

  const shown = useMemo(() => series.filter((s) => !hidden.has(s.name)), [series, hidden]);
  const labelOf = (i: number) => xLabels?.[i] ?? (xIsTime ? fmtTs(xs[i]) : String(i + 1));
  const tickOf = (i: number) => xLabels?.[i] ?? (xIsTime ? fmtTick(xs[i], spanMs) : String(i + 1));

  const { lo, hi, ticks } = useMemo(() => {
    const vals = shown.flatMap((s) => s.ys).filter((v): v is number => v != null);
    if (!vals.length) return niceScale(0, 1);
    let min = Math.min(...vals);
    const max = Math.max(...vals);
    if (kind === 'bar' && min > 0) min = 0;
    return niceScale(min, max, 4);
  }, [shown, kind]);

  const n = xs.length;
  const x0 = xs[0];
  const xSpan = xs[n - 1] - x0 || 1;
  const xPos = (i: number) =>
    kind === 'bar' ? M.l + ((i + 0.5) / n) * IW : M.l + (n === 1 ? IW / 2 : ((xs[i] - x0) / xSpan) * IW);
  const yPos = (v: number) => M.t + IH - ((v - lo) / (hi - lo || 1)) * IH;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const px = e.clientX - box.left;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(xPos(i) - px);
      if (d < bestD) { bestD = d; best = i; }
    }
    setHover(px < M.l - 4 || px > W - M.r + 4 ? null : best);
  };

  const tickIdx = useMemo(() => {
    const count = Math.max(2, Math.min(n, Math.floor(IW / 90)));
    return Array.from(new Set(Array.from({ length: count }, (_, k) => Math.round((k * (n - 1)) / Math.max(1, count - 1)))));
  }, [n, IW]);

  const linePaths = shown.map((s) => {
    let d = '';
    let pen = false;
    s.ys.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${xPos(i).toFixed(1)} ${yPos(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  });

  const bandW = IW / n;
  const groupW = Math.min(bandW * 0.8, 60 * shown.length);
  const barW = groupW / Math.max(1, shown.length);

  const tipW = 180;
  const tipH = 22 + shown.length * 15;
  const tipX = hover != null ? Math.min(Math.max(xPos(hover) + 10, M.l), W - tipW - 4) : 0;
  const flip = hover != null && xPos(hover) + 10 + tipW > W - 4;

  return (
    <div ref={boxRef}>
      <style>{CSS}</style>
      {series.length > 1 && (
        <div className="ma-legend">
          {series.map((s) => (
            <button
              key={s.name}
              className="ma-chip"
              aria-pressed={!hidden.has(s.name)}
              onClick={() => setHidden((h) => { const x = new Set(h); x.has(s.name) ? x.delete(s.name) : x.add(s.name); return x; })}
            >
              <i style={{ background: s.color }} />{s.name}
            </button>
          ))}
        </div>
      )}
      <svg
        ref={svgRef}
        className="ma-chart"
        width={W}
        height={H}
        style={{ display: 'block', maxWidth: '100%' }}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label={`Chart of ${series.map((s) => s.name).join(', ')}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="ma-grid" x1={M.l} x2={W - M.r} y1={yPos(t)} y2={yPos(t)} />
            <text x={M.l - 5} y={yPos(t) + 3} textAnchor="end">{fmtNum(t)}</text>
          </g>
        ))}
        {tickIdx.map((i) => (
          <text key={i} x={xPos(i)} y={H - 7} textAnchor={i === 0 && kind === 'line' ? 'start' : i === n - 1 && kind === 'line' ? 'end' : 'middle'}>
            {tickOf(i)}
          </text>
        ))}

        {kind === 'line'
          ? shown.map((s, k) => (
              <g key={s.name}>
                <path d={linePaths[k]} fill="none" stroke={s.color} strokeWidth={1.8} strokeLinejoin="round" />
                {n <= 80 && s.ys.map((v, i) => v != null && <circle key={i} cx={xPos(i)} cy={yPos(v)} r={2.4} fill={s.color} />)}
              </g>
            ))
          : shown.map((s, k) => (
              <g key={s.name}>
                {s.ys.map((v, i) => {
                  if (v == null) return null;
                  const base = yPos(Math.max(lo, Math.min(0, hi)));
                  const top = yPos(v);
                  return (
                    <rect
                      key={i}
                      x={xPos(i) - groupW / 2 + k * barW + 0.5}
                      y={Math.min(top, base)}
                      width={Math.max(1, barW - 1)}
                      height={Math.max(1, Math.abs(base - top))}
                      fill={s.color}
                      rx={2}
                      opacity={hover == null || hover === i ? 1 : 0.55}
                    />
                  );
                })}
              </g>
            ))}

        {hover != null && (
          <g pointerEvents="none">
            {kind === 'line' && <line x1={xPos(hover)} x2={xPos(hover)} y1={M.t} y2={M.t + IH} stroke="var(--text3, #94a3b8)" strokeDasharray="3 3" />}
            <g transform={`translate(${flip ? xPos(hover) - 10 - tipW : tipX},${M.t + 2})`}>
              <rect width={tipW} height={tipH} rx={6} fill="var(--card-bg, #fff)" stroke="var(--border, #cbd5e1)" />
              <text x={8} y={15} style={{ fontWeight: 700, fill: 'var(--text, #0f172a)' }}>{labelOf(hover)}</text>
              {shown.map((s, k) => (
                <g key={s.name} transform={`translate(8,${30 + k * 15})`}>
                  <circle cx={4} cy={-3} r={3.5} fill={s.color} />
                  <text x={14} y={0}>
                    {s.name.length > 17 ? `${s.name.slice(0, 16)}…` : s.name}: <tspan style={{ fontWeight: 700, fill: 'var(--text, #0f172a)' }}>{s.ys[hover] == null ? '—' : fmtNum(s.ys[hover] as number)}</tspan>
                  </text>
                </g>
              ))}
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}

// ── Donut + legend (share of each value) ──────────────────────────────────────

const toneColor = (label: string, k: number): string => {
  if (/success|ok\b|normal|online|active|complete|restore|read/i.test(label)) return '#16a34a';
  if (/fail|error|critical|offline|tamper|fault|cover|magnet|timeout/i.test(label)) return '#dc2626';
  if (/warn|pending|retry|partial|low|sag|swell/i.test(label)) return '#d97706';
  return PALETTE[k % PALETTE.length];
};

export function Donut({ items, total }: { items: { label: string; count: number }[]; total: number }) {
  const R = 40;
  const C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <svg viewBox="0 0 120 120" width={96} height={96} role="img" aria-label="Share by value">
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--border, #e2e8f0)" strokeWidth="16" />
        {items.map((it, k) => {
          const len = (it.count / total) * C;
          const el = (
            <circle
              key={it.label}
              cx="60" cy="60" r={R} fill="none"
              stroke={toneColor(it.label, k)} strokeWidth="16"
              strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc}
              transform="rotate(-90 60 60)"
            />
          );
          acc += len;
          return el;
        })}
        <text x="60" y="58" textAnchor="middle" style={{ fontSize: 18, fontWeight: 700, fill: 'var(--text, #0f172a)' }}>{total.toLocaleString()}</text>
        <text x="60" y="73" textAnchor="middle" style={{ fontSize: 9, fill: 'var(--text2, #64748b)' }}>records</text>
      </svg>
      <div style={{ display: 'grid', gap: 3, fontSize: 11.5, minWidth: 130, flex: 1 }}>
        {items.map((it, k) => (
          <div key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <i style={{ width: 9, height: 9, borderRadius: 2, background: toneColor(it.label, k), flexShrink: 0 }} />
            <span style={{ flex: 1, color: 'var(--text)' }}>{it.label}</span>
            <b>{it.count.toLocaleString()}</b>
            <span style={{ color: 'var(--text3)', width: 40, textAlign: 'right' }}>{((it.count / total) * 100).toFixed(0)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Horizontal count bars (many distinct values) ──────────────────────────────

export function CountBars({ items, total }: { items: { label: string; count: number }[]; total: number }) {
  const max = Math.max(...items.map((i) => i.count), 1);
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {items.map((it, k) => (
        <div key={it.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 38%) 1fr 64px', gap: 8, alignItems: 'center', fontSize: 12 }}>
          <span title={it.label} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text)' }}>{it.label}</span>
          <div style={{ background: 'var(--border, #e2e8f0)', borderRadius: 4, height: 10 }}>
            <div style={{ width: `${(it.count / max) * 100}%`, height: '100%', borderRadius: 4, background: toneColor(it.label, k) }} />
          </div>
          <span style={{ textAlign: 'right' }}><b>{it.count.toLocaleString()}</b> <span style={{ color: 'var(--text3)' }}>{((it.count / total) * 100).toFixed(0)}%</span></span>
        </div>
      ))}
    </div>
  );
}