import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';

import AnalysisPanel, { type PanelState } from '../components/AnalysisPanel';
import MeterLocationMap from '../components/MeterLocationMap';
import { isAbortError } from '../services/hesDashboardService';
import { downloadXlsx, type Cell, type SheetSpec } from '../services/xlsxService';
import {
  ANALYSIS_TABS,
  DEFAULT_ANALYSIS_TAB,
  LOG_TABS,
  METER_NO_PATTERN,
  RANGE_PRESETS,
  defaultRange,
  devTypeOf,
  fetchMeterProfile,
  fmtApiDate,
  loadLogData,
  loadSectionData,
  rangeError,
  type DateRange,
  type MeterProfile,
} from '../services/meterAnalysisService';
import type { HesDeviceListTable } from '../types/hesDashboard.types';

const ctl: React.CSSProperties = {
  padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none',
};

// ─── Lazy loader: one API call per (key), only while a key is set ─────────────
// Results are cached by key, so switching back to a tab is instant; Retry
// bypasses the cache. Changing the key cancels the request still in flight.
function useLazyTable(key: string | null, loader: (signal: AbortSignal) => Promise<HesDeviceListTable>) {
  const cache = useRef(new Map<string, HesDeviceListTable>());
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<PanelState>({ loading: false, error: '', table: null });

  useEffect(() => {
    if (!key) { setState({ loading: false, error: '', table: null }); return; }
    const hit = cache.current.get(key);
    if (hit) { setState({ loading: false, error: '', table: hit }); return; }

    const ac = new AbortController();
    setState({ loading: true, error: '', table: null });
    loaderRef.current(ac.signal)
      .then((table) => {
        if (ac.signal.aborted) return;
        if (cache.current.size >= 30) cache.current.delete(cache.current.keys().next().value as string);
        cache.current.set(key, table);
        setState({ loading: false, error: '', table });
      })
      .catch((err: unknown) => {
        if (ac.signal.aborted || isAbortError(err)) return;
        setState({ loading: false, error: err instanceof Error ? err.message : 'Request failed.', table: null });
      });
    return () => ac.abort();
  }, [key, nonce]);

  const reload = () => { if (key) cache.current.delete(key); setNonce((n) => n + 1); };
  /** Already-loaded table for any key (never triggers a request). */
  const peek = (k: string) => cache.current.get(k);
  return { state, reload, peek };
}

// ─── Small display helpers ────────────────────────────────────────────────────

interface Field { l: string; v?: string; /** keep the row even when empty */ always?: boolean }

/** Compact two-column label/value grid. Empty optional fields are hidden. */
function Fields({ items }: { items: Field[] }) {
  const shown = items.filter((i) => i.always || i.v);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '7px 14px' }}>
      {shown.map((i) => (
        <div key={i.l} style={{ minWidth: 0, gridColumn: (i.v ?? '').length > 24 ? '1 / -1' : undefined }}>
          <div style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '.4px', color: 'var(--text3)' }}>{i.l}</div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', wordBreak: 'break-word' }}>{i.v || '—'}</div>
        </div>
      ))}
    </div>
  );
}

function InfoCard({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  return (
    <div className="md-section-box" style={{ minWidth: 0, padding: '10px 12px' }}>
      <div className="md-sec-hd" style={{ marginBottom: 8 }}><i className={`ti ${icon}`} /> {title}</div>
      {children}
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="md-section-box" aria-hidden="true" style={{ padding: '10px 12px' }}>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} style={{ height: 12, margin: '10px 0', borderRadius: 4, background: 'var(--border)', opacity: 0.5, width: `${55 + ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

const stamp = (d = new Date()) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function MeterAnalysisPage() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  // A meter can arrive from ?meter=… or from the Devices page (router state).
  const fromState = (location.state as any)?.meter;
  const initial = (params.get('meter') || fromState?.serial || '').trim();

  const [input, setInput] = useState(initial);
  const [meterNo, setMeterNo] = useState(initial);
  const [inputError, setInputError] = useState('');
  const [logId, setLogId] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState('');

  // Meter profile (getDeviceList)
  const [profile, setProfile] = useState<{ loading: boolean; error: string; data: MeterProfile | null }>({
    loading: !!initial, error: '', data: null,
  });
  const [profileTry, setProfileTry] = useState(0);

  useEffect(() => {
    if (!meterNo) { setProfile({ loading: false, error: '', data: null }); return; }
    const ac = new AbortController();
    setProfile({ loading: true, error: '', data: null });
    fetchMeterProfile(meterNo, ac.signal)
      .then((data) => { if (!ac.signal.aborted) setProfile({ loading: false, error: '', data }); })
      .catch((err: unknown) => {
        if (ac.signal.aborted || isAbortError(err)) return;
        setProfile({ loading: false, error: err instanceof Error ? err.message : 'Unable to load the meter.', data: null });
      });
    return () => ac.abort();
  }, [meterNo, profileTry]);

  const search = () => {
    const v = input.trim();
    if (!METER_NO_PATTERN.test(v)) { setInputError('Enter a valid meter number (letters and digits only), e.g. MZ3000698.'); return; }
    setInputError('');
    if (v === meterNo) { setProfileTry((n) => n + 1); data.reload(); if (log) logs.reload(); return; }
    setMeterNo(v);
    setParams({ meter: v }, { replace: true });
    setLogId(null);
  };

  // Date range – default is today 00:00 → now; applies to all data and log tabs.
  const [draft, setDraft] = useState<DateRange>(defaultRange);
  const [range, setRange] = useState<DateRange>(draft);
  const draftError = rangeError(draft);
  const applyRange = (r: DateRange = draft) => { if (!rangeError(r)) { setDraft(r); setRange(r); } };

  const p = profile.data;
  const devType = p ? devTypeOf(p) : null;

  // Meter data tabs
  const [tabId, setTabId] = useState(DEFAULT_ANALYSIS_TAB);
  const tab = ANALYSIS_TABS.find((t) => t.section.id === tabId) ?? ANALYSIS_TABS[0];
  const usesDates = tab.section.supportsDateFilter !== false;
  const dataKey = p && devType ? `${p.meterNo}|${devType}|${tab.section.id}|${usesDates ? `${range.from}~${range.to}` : ''}` : null;
  const data = useLazyTable(dataKey, (signal) => loadSectionData(tab.section, p!.meterNo, devType!, range, signal));

  // Log tabs (nothing is requested until one is clicked)
  const log = LOG_TABS.find((l) => l.id === logId) ?? null;
  const logKey = p && log ? `${p.meterNo}|log|${log.id}|${range.from}~${range.to}` : null;
  const logs = useLazyTable(logKey, (signal) => loadLogData(log!, p!.meterNo, range, signal));

  const f = p?.fields ?? {};
  const shortRange = `${range.from.replace('T', ' ')} → ${range.to.replace('T', ' ')}`;

  const dataKeyFor = (t: (typeof ANALYSIS_TABS)[number]) =>
    `${p!.meterNo}|${devType}|${t.section.id}|${t.section.supportsDateFilter !== false ? `${range.from}~${range.to}` : ''}`;

  // ── Excel: meter summary + every API already loaded for this meter and range ──
  const exportAll = () => {
    if (!p || !devType) return;
    const H = (v: string): Cell => ({ v, s: 'h' });
    const B = (v: string): Cell => ({ v, s: 'b' });

    const loaded: { sheet: string; rows: number; table: NonNullable<ReturnType<typeof data.peek>> }[] = [];
    ANALYSIS_TABS.forEach((t) => {
      const table = data.peek(dataKeyFor(t));
      if (table) loaded.push({ sheet: t.section.title, rows: table.rows.length, table });
    });
    LOG_TABS.forEach((l) => {
      const table = logs.peek(`${p.meterNo}|log|${l.id}|${range.from}~${range.to}`);
      if (table) loaded.push({ sheet: `Log - ${l.title}`, rows: table.rows.length, table });
    });

    const kv = (items: Field[]): Cell[][] => items.filter((i) => i.always || i.v).map((i) => [B(i.l), i.v || '—']);
    const summary: Cell[][] = [
      [{ v: `Meter Analysis – ${p.meterNo}`, s: 't' }],
      [B('Exported'), new Date().toLocaleString('en-IN')],
      [B('Date range'), shortRange],
      [B('API device type'), devType],
      [],
      [H('Consumer Info'), H('')],
      ...kv(consumerFields),
      [],
      [H('Meter Info'), H('')],
      ...kv(meterFields),
      [],
      [H('Location'), H('')],
      ...kv([{ l: 'Latitude', v: p.lat != null ? String(p.lat) : '' }, { l: 'Longitude', v: p.lng != null ? String(p.lng) : '' }]),
      [],
      [H('Data included'), H('Records')],
      ...(loaded.length
        ? loaded.map((x): Cell[] => [x.sheet, x.rows])
        : [['No data tab has been opened yet – only the details above are exported.', '']] as Cell[][]),
    ];

    const sheets: SheetSpec[] = [{ name: 'Meter Summary', rows: summary, widths: [28, 60] }];
    loaded.forEach((x) => {
      if (!x.rows) return;
      sheets.push({ name: x.sheet, header: true, numeric: true, rows: [x.table.columns, ...x.table.rows] });
    });

    downloadXlsx(sheets, `MeterAnalysis_${p.meterNo}_${stamp()}`);
    setExportNote(`Exported ${sheets.length} sheet${sheets.length === 1 ? '' : 's'}`);
    window.setTimeout(() => setExportNote(''), 4000);
  };

  // Field lists are shared by the cards and the Excel export.
  const consumerFields: Field[] = [
    { l: 'Consumer Name', v: f['Consumer Name'], always: true },
    { l: 'Consumer No', v: f['Consumer No'], always: true },
    { l: 'Phone No', v: f['Phone No'], always: true },
    { l: 'Payment Mode', v: f['Payment Mode'] },
    { l: 'Group', v: f['Group'] },
    { l: 'Address', v: f['Address'], always: true },
    { l: 'Zone', v: f['Zone Name'] },
    { l: 'Circle', v: f['Circle Name'] },
    { l: 'Division', v: f['Division Name'] },
    { l: 'Sub-Division', v: f['Subdivision Name'] },
    { l: 'Substation', v: f['Substation Name'] },
    { l: 'Feeder', v: f['Feeder Name'] },
    { l: 'DT', v: f['DT'] },
  ];
  const meterFields: Field[] = [
    { l: 'Meter S.No.', v: p?.meterNo, always: true },
    { l: 'Meter Type', v: f['Meter Type'], always: true },
    { l: 'Manufacturer', v: f['Manufacturer'], always: true },
    { l: 'Installation Date', v: p ? fmtApiDate(f['Installation Date']) : '' },
    { l: 'Meter Mode', v: f['Meter Mode'] },
    { l: 'Bill Mode', v: f['Bill Mode'] },
    { l: 'Metering Mode', v: f['Metering Mode'] },
    { l: 'Network', v: f['Network'] },
    { l: 'NIC IPV6', v: f['NIC IPV6'] },
  ];

  const tabBar: React.CSSProperties = { overflowX: 'auto', flexWrap: 'nowrap', paddingBottom: 2, marginBottom: 10 };
  const tabBtn: React.CSSProperties = { whiteSpace: 'nowrap', flexShrink: 0 };

  return (
    <div>
      {/* ── Header: title left · search / Fetch / Export right ── */}
      <div className="card" style={{ marginBottom: 10, padding: '8px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 180 }}>
            <i className="ti ti-chart-infographic" style={{ color: 'var(--accent)', fontSize: 18 }} />
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>Meter Analysis</span>
            {p && devType && <span className="pill pill-blue" title="Device type sent to the data APIs">{f['Meter Type'] || devType} · {devType}</span>}
          </div>

          <input
            aria-label="Meter number"
            placeholder="Meter No."
            maxLength={40}
            value={input}
            onChange={(e) => { setInput(e.target.value); setInputError(''); }}
            onKeyDown={(e) => e.key === 'Enter' && search()}
            style={{ ...ctl, width: 'calc(14ch + 22px)', boxSizing: 'border-box' }}
          />
          <button className="btn-sm btn-primary" onClick={search} disabled={profile.loading}>
            <i className="ti ti-search" /> {profile.loading ? 'Fetching…' : 'Fetch'}
          </button>
          <button
            className="btn-sm"
            onClick={exportAll}
            disabled={!p}
            title="Download consumer info, meter info and every data/log tab you have opened as an Excel file"
          >
            <i className="ti ti-file-spreadsheet" /> Export
          </button>
        </div>
        {(inputError || exportNote) && (
          <div role={inputError ? 'alert' : 'status'} style={{ fontSize: 11.5, marginTop: 6, textAlign: 'right', color: inputError ? '#dc2626' : '#16a34a' }}>
            {inputError || <><i className="ti ti-circle-check" /> {exportNote}</>}
          </div>
        )}
      </div>

      {/* ── Empty / error states ── */}
      {!meterNo && (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text3)', padding: '1.75rem 1rem' }}>
          <i className="ti ti-search" style={{ fontSize: 24, display: 'block', marginBottom: 4 }} />
          <div style={{ fontSize: 12.5 }}>Enter a meter number and press Fetch.</div>
        </div>
      )}

      {meterNo && profile.error && (
        <div className="card" role="alert" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', color: '#b91c1c' }}>
          <i className="ti ti-alert-circle" />
          <span style={{ flex: 1 }}>{profile.error}</span>
          <button className="btn-sm" onClick={() => setProfileTry((n) => n + 1)}><i className="ti ti-refresh" /> Retry</button>
        </div>
      )}

      {meterNo && !profile.error && (
        <>
          {/* ── Consumer · Meter · Map ── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 270px), 1fr))', gap: 10, marginBottom: 10 }}>
            {profile.loading || !p ? (
              <>
                <CardSkeleton /><CardSkeleton /><CardSkeleton />
              </>
            ) : (
              <>
                <InfoCard icon="ti-user" title="Consumer Info"><Fields items={consumerFields} /></InfoCard>
                <InfoCard icon="ti-device-analytics" title="Meter Info"><Fields items={meterFields} /></InfoCard>
                <InfoCard icon="ti-map-pin" title="Meter Location">
                  <MeterLocationMap lat={p.lat} lng={p.lng} label={p.meterNo} height={178} />
                </InfoCard>
              </>
            )}
          </div>

          {p && devType && (
            <>
              {/* ── Date range ── */}
              <div className="card" style={{ marginBottom: 10, padding: '8px 12px' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text2)' }}><i className="ti ti-calendar-time" /> Date range</span>
                  <input type="datetime-local" aria-label="From" style={ctl} value={draft.from} max={draft.to || undefined}
                    onChange={(e) => setDraft({ ...draft, from: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && applyRange()} />
                  <span style={{ fontSize: 12, color: 'var(--text3)' }}>to</span>
                  <input type="datetime-local" aria-label="To" style={ctl} value={draft.to} min={draft.from || undefined}
                    onChange={(e) => setDraft({ ...draft, to: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && applyRange()} />
                  <button className="btn-sm btn-primary" disabled={!!draftError} onClick={() => applyRange()}>
                    <i className="ti ti-check" /> Apply
                  </button>
                  <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap', marginLeft: 'auto' }}>
                    {RANGE_PRESETS.map((r) => (
                      <button key={r.label} className="btn-sm" style={{ fontSize: 11 }} onClick={() => applyRange(r.make())}>{r.label}</button>
                    ))}
                  </span>
                </div>
                <div style={{ fontSize: 10.5, marginTop: 4, color: draftError ? '#dc2626' : 'var(--text3)' }} role={draftError ? 'alert' : undefined}>
                  {draftError || `Showing ${shortRange} · applies to all data and logs below`}
                </div>
              </div>

              {/* ── Meter data ── */}
              <div className="card" style={{ marginBottom: 10, padding: '10px 12px' }}>
                <div className="mdetail-tabs" role="tablist" aria-label="Meter data type" style={tabBar}>
                  {ANALYSIS_TABS.map((t) => (
                    <button
                      key={t.section.id}
                      role="tab"
                      aria-selected={tab.section.id === t.section.id}
                      className={`mdetail-tab ${tab.section.id === t.section.id ? 'active' : ''}`}
                      style={tabBtn}
                      onClick={() => setTabId(t.section.id)}
                    >
                      <i className={`ti ${t.icon}`} /> {t.section.title}
                    </button>
                  ))}
                </div>
                <AnalysisPanel
                  key={`${p.meterNo}|${tab.section.id}`}
                  title={tab.section.title}
                  desc={tab.desc}
                  icon={tab.icon}
                  state={data.state}
                  onRetry={data.reload}
                  csvName={`${p.meterNo}_${tab.section.id}`}
                  preferBars={tab.preferBars}
                  loadingText={`Fetching ${tab.section.title} for ${p.meterNo}…`}
                />
              </div>

              {/* ── Logs ── */}
              <div className="card" style={{ padding: '10px 12px' }}>
                <div className="md-sec-hd" style={{ marginBottom: 6 }}><i className="ti ti-list-details" /> Logs</div>
                <div className="mdetail-tabs" role="tablist" aria-label="Log type" style={tabBar}>
                  {LOG_TABS.map((l) => (
                    <button
                      key={l.id}
                      role="tab"
                      aria-selected={logId === l.id}
                      className={`mdetail-tab ${logId === l.id ? 'active' : ''}`}
                      style={tabBtn}
                      onClick={() => setLogId(l.id)}
                    >
                      <i className={`ti ${l.icon}`} /> {l.title}
                    </button>
                  ))}
                </div>
                {log ? (
                  <AnalysisPanel
                    key={`${p.meterNo}|${log.id}`}
                    title={log.title}
                    desc={log.desc}
                    icon={log.icon}
                    state={logs.state}
                    onRetry={logs.reload}
                    csvName={`${p.meterNo}_${log.id}_log`}
                    loadingText={`Fetching ${log.title} for ${p.meterNo}…`}
                  />
                ) : (
                  <div style={{ padding: '1rem 0', textAlign: 'center', color: 'var(--text3)', fontSize: 12.5 }}>
                    Select a log type to load it for the chosen date range.
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}