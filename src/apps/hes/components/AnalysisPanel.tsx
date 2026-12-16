import React, { useMemo, useState } from 'react';
import MeterDataTable, { exportCsv, viewRows, type TableSort } from './MeterDataTable';
import { CountBars, Donut, TrendChart } from './AnalysisCharts';
import { analyze, fmtNum, fmtTs, type TrendGroup } from '../services/analysisEngine';
import type { HesDeviceListTable } from '../types/hesDashboard.types';

export interface PanelState {
  loading: boolean;
  error: string;
  table: HesDeviceListTable | null;
}

const KPI_ICON: Record<string, string> = {
  energy: 'ti-plug', power: 'ti-activity', voltage: 'ti-bolt', current: 'ti-current-ac', pf: 'ti-chart-pie', freq: 'ti-wave-square', other: 'ti-hash',
};
const NOTE_COLOR = { ok: '#16a34a', warn: '#d97706', info: 'var(--text2)' } as const;
const NOTE_ICON = { ok: 'ti-circle-check', warn: 'ti-alert-triangle', info: 'ti-info-circle' } as const;

function Spinner() {
  return (
    <svg width={16} height={16} viewBox="0 0 50 50" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
      <circle cx="25" cy="25" r="20" fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="6" />
      <path d="M25 5a20 20 0 0 1 20 20" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round">
        <animateTransform attributeName="transform" type="rotate" from="0 25 25" to="360 25 25" dur="0.8s" repeatCount="indefinite" />
      </path>
    </svg>
  );
}

function ChartCard({ title, sub, children, right }: { title: string; sub?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="md-section-box" style={{ minWidth: 0 }}>
      <div className="md-sec-hd" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ flex: 1 }}>{title}</span>
        {right}
      </div>
      {sub && <div style={{ fontSize: 10.5, color: 'var(--text3)', margin: '-2px 0 6px', lineHeight: 1.35 }}>{sub}</div>}
      {children}
    </div>
  );
}

function TrendCard({ g, a, preferBars }: { g: TrendGroup; a: ReturnType<typeof analyze>; preferBars?: boolean }) {
  const canBar = a.xs.length <= 60;
  const [kind, setKind] = useState<'line' | 'bar'>(preferBars && canBar ? 'bar' : 'line');
  const effective = canBar ? kind : 'line';
  return (
    <ChartCard
      title={g.title}
      sub={g.hint}
      right={canBar && (
        <span style={{ display: 'inline-flex', gap: 4 }}>
          {(['line', 'bar'] as const).map((k) => (
            <button key={k} className="btn-sm" aria-pressed={effective === k} onClick={() => setKind(k)}
              style={{ padding: '2px 8px', fontSize: 10, ...(effective === k ? { background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)' } : {}) }}>
              <i className={`ti ${k === 'line' ? 'ti-chart-line' : 'ti-chart-bar'}`} /> {k === 'line' ? 'Line' : 'Bar'}
            </button>
          ))}
        </span>
      )}
    >
      <TrendChart xs={a.xs} xLabels={a.xLabels} xIsTime={!!a.timeCol} spanMs={a.spanMs} series={g.series} kind={effective} />
      {g.notes.length > 0 && (
        <div style={{ display: 'grid', gap: 2, marginTop: 6, fontSize: 11 }}>
          {g.notes.map((n, i) => (
            <div key={i} style={{ color: NOTE_COLOR[n.tone], display: 'flex', gap: 5 }}>
              <i className={`ti ${NOTE_ICON[n.tone]}`} style={{ marginTop: 1 }} />
              <span>{n.text}</span>
            </div>
          ))}
        </div>
      )}
    </ChartCard>
  );
}

export default function AnalysisPanel({
  title, desc, icon, state, onRetry, csvName, preferBars, loadingText,
}: {
  title: string;
  desc?: string;
  icon?: string;
  state: PanelState;
  onRetry: () => void;
  csvName: string;
  preferBars?: boolean;
  loadingText: string;
}) {
  const { loading, error, table } = state;
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<TableSort>(null);
  const [showTable, setShowTable] = useState(true);

  const analysis = useMemo(() => (table ? analyze(table) : null), [table]);
  const rows = useMemo(() => (table ? viewRows(table.columns, table.rows, search, sort) : []), [table, search, sort]);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)' }}>
            {icon && <i className={`ti ${icon}`} style={{ color: 'var(--accent)', marginRight: 6 }} />}{title}
            {table && <span style={{ fontWeight: 500, fontSize: 11, color: 'var(--text3)', marginLeft: 8 }}>{table.rows.length.toLocaleString()} record{table.rows.length === 1 ? '' : 's'}</span>}
          </div>
          {desc && <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 1 }}>{desc}</div>}
        </div>
        {table && table.rows.length > 0 && (
          <button className="btn-sm" onClick={() => exportCsv(table.columns, rows, csvName)}>
            <i className="ti ti-file-export" /> Export CSV
          </button>
        )}
      </div>

      {loading && (
        <div role="status" style={{ padding: '2rem 0', textAlign: 'center', color: 'var(--text2)', fontSize: 13 }}>
          <Spinner /> {loadingText}
        </div>
      )}

      {!loading && error && (
        <div role="alert" style={{ padding: '1rem', border: '1px solid #fecaca', background: '#fef2f2', color: '#b91c1c', borderRadius: 8, fontSize: 12.5, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <i className="ti ti-alert-circle" />
          <span style={{ flex: 1 }}>{error}</span>
          <button className="btn-sm" onClick={onRetry}><i className="ti ti-refresh" /> Retry</button>
        </div>
      )}

      {!loading && !error && table && table.rows.length === 0 && (
        <div style={{ padding: '1.25rem 0', textAlign: 'center', color: 'var(--text3)', fontSize: 12.5 }}>
          <i className="ti ti-database-off" style={{ fontSize: 20, display: 'block', marginBottom: 4 }} />
          No data returned for this meter and period. Try a wider date range.
        </div>
      )}

      {!loading && !error && table && analysis && table.rows.length > 0 && (
        <>
          {/* KPI strip */}
          {analysis.kpis.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 6, marginBottom: 10 }}>
              {analysis.kpis.map((k) => (
                <div key={k.name} className="md-kpi-box" style={{ alignItems: 'flex-start' }}>
                  <div className="mdk-icon ic-blue"><i className={`ti ${KPI_ICON[k.cat]}`} /></div>
                  <div style={{ minWidth: 0 }}>
                    <div className="mdk-label" title={k.name}>{k.name}</div>
                    <div className="mdk-val">{fmtNum(k.latest)}</div>
                    {table.rows.length > 1 && (
                      <div style={{ fontSize: 10, color: 'var(--text3)' }}>
                        min {fmtNum(k.min)} · avg {fmtNum(k.avg)} · max {fmtNum(k.max)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {analysis.to != null && table.rows.length > 1 && analysis.kpis.length > 0 && (
            <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 10 }}>
              <i className="ti ti-clock" /> Latest values are from {fmtTs(analysis.to)}.
            </div>
          )}

          {/* Single record → key/value view */}
          {table.rows.length === 1 && (
            <div className="md-param-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 2, marginBottom: 10 }}>
              {table.columns.map((c, i) => (
                <div className="md-param-item" key={c}>
                  <span className="mp-label">{c}</span>
                  <span className="mp-val">{table.rows[0][i] || '—'}</span>
                </div>
              ))}
            </div>
          )}

          {/* Charts */}
          {(analysis.groups.length > 0 || analysis.categories.length > 0 || analysis.timeline) && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: 10, marginBottom: 10 }}>
              {analysis.groups.map((g) => <TrendCard key={g.key} g={g} a={analysis} preferBars={preferBars} />)}

              {analysis.timeline && (
                <ChartCard
                  title={`Records per ${analysis.timeline.unit}`}
                  sub="When these records happened – tall bars are busy periods."
                >
                  <TrendChart
                    xs={analysis.timeline.xs}
                    xLabels={null}
                    xIsTime
                    spanMs={analysis.spanMs}
                    kind="bar"
                    series={[{ name: 'Records', ys: analysis.timeline.counts, color: '#2563eb' }]}
                  />
                </ChartCard>
              )}

              {analysis.categories.map((c) => (
                <ChartCard key={c.column} title={`Records by ${c.column}`} sub="How the records split across each value.">
                  {c.items.length <= 6 ? <Donut items={c.items} total={c.total} /> : <CountBars items={c.items} total={c.total} />}
                </ChartCard>
              ))}
            </div>
          )}

          {/* Raw data */}
          {table.rows.length > 1 && (
            <div className="md-section-box">
              <div className="md-sec-hd" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={() => setShowTable((s) => !s)} style={{ all: 'unset', cursor: 'pointer', flex: 1 }}>
                  <i className={`ti ${showTable ? 'ti-chevron-down' : 'ti-chevron-right'}`} /> Raw data
                </button>
                {showTable && (
                  <input
                    className="search-input"
                    placeholder="Search rows…"
                    aria-label="Search rows"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{ maxWidth: 220 }}
                  />
                )}
              </div>
              {showTable && (
                <MeterDataTable
                  columns={table.columns}
                  rows={rows}
                  total={table.rows.length}
                  sort={sort}
                  onSort={setSort}
                  maxHeight={300}
                  resetKey={`${search}|${sort?.col ?? ''}${sort?.dir ?? ''}`}
                />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}