import React, { useState, useEffect, useRef, useMemo } from 'react';
import dashboardApi from '../../api/dashboardApi';

/* ─────────────────────────────────────────────────────────────────────────────
   CHART PRIMITIVES
───────────────────────────────────────────────────────────────────────────── */

function Sparkline({ data, color }: { data?: any; color?: any }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 80); return () => clearTimeout(t); }, []);
  const w = 84, h = 34, p = 3;
  const mn = Math.min(...data), mx = Math.max(...data);
  const tx = i => p + (i / (data.length - 1)) * (w - p * 2);
  const ty = v => h - p - ((v - mn) / (mx - mn || 1)) * (h - p * 2);
  const line = on ? data.map((v, i) => `${i ? 'L' : 'M'}${tx(i).toFixed(1)},${ty(v).toFixed(1)}`).join(' ') : '';
  const area = line ? `${line} L${tx(data.length - 1)},${h - p} L${p},${h - p} Z` : '';
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {area && <path d={area} fill={color} opacity={0.1} />}
      {line && <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'd .5s ease' }} />}
      {on && data.map((v, i) => <circle key={i} cx={tx(i)} cy={ty(v)} r="2.2" fill="#fff" stroke={color} strokeWidth="1.6" />)}
    </svg>
  );
}

function RingChart({ data, size = 130, inner = 0.58, center }: { data?: any; size?: any; inner?: any; center?: any }) {
  const [on, setOn] = useState(false);
  const [hov, setHov] = useState<any>(null);
  useEffect(() => { const t = setTimeout(() => setOn(true), 100); return () => clearTimeout(t); }, []);
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const R = size / 2 - 2, r = R * inner;
  const cx = size / 2, cy = size / 2;
  let ang = -Math.PI / 2;

  const slices = data.map((d, i) => {
    const sweep = (d.value / total) * Math.PI * 2;
    const a1 = ang, a2 = ang + sweep;
    ang = a2;
    const scale = hov === i ? 1.05 : 1;
    const x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
    const x2 = cx + R * Math.cos(a2), y2 = cy + R * Math.sin(a2);
    const ix1 = cx + r * Math.cos(a1), iy1 = cy + r * Math.sin(a1);
    const ix2 = cx + r * Math.cos(a2), iy2 = cy + r * Math.sin(a2);
    const large = sweep > Math.PI ? 1 : 0;
    const path = on
      ? `M${ix1},${iy1} L${x1},${y1} A${R},${R} 0 ${large},1 ${x2},${y2} L${ix2},${iy2} A${r},${r} 0 ${large},0 ${ix1},${iy1} Z`
      : `M${cx},${cy} L${cx},${cy} A0,0 0 0,1 ${cx},${cy} Z`;
    return { ...d, path, scale, pct: ((d.value / total) * 100).toFixed(1) };
  });

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {slices.map((s, i) => (
          <path key={i} d={s.path} fill={s.color}
            style={{
              transform: `scale(${s.scale})`,
              transformOrigin: `${cx}px ${cy}px`,
              transition: `d .65s cubic-bezier(.4,0,.2,1) ${i * .06}s, transform .2s ease`,
              cursor: 'pointer', filter: hov === i ? `drop-shadow(0 2px 6px ${s.color}66)` : 'none',
            }}
            onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)}
          />
        ))}
        <circle cx={cx} cy={cy} r={r} fill="#fff" />
      </svg>
      <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', textAlign: 'center', pointerEvents: 'none' }}>
        {hov !== null ? (
          <>
            <div style={{ fontSize: size * 0.105, fontWeight: 800, color: slices[hov]?.color, lineHeight: 1 }}>{slices[hov]?.pct}%</div>
            <div style={{ fontSize: size * 0.075, color: '#64748b', marginTop: 2, maxWidth: size * 0.6, lineHeight: 1.2 }}>{slices[hov]?.label}</div>
          </>
        ) : center}
      </div>
    </div>
  );
}

function TrendChart({ datasets, labels, height = 158 }: { datasets?: any; labels?: any; height?: any }) {
  const [on, setOn] = useState(false);
  const [tooltip, setTooltip] = useState<any>(null);
  useEffect(() => { const t = setTimeout(() => setOn(true), 120); return () => clearTimeout(t); }, []);
  const W = 540, pL = 36, pR = 10, pT = 12, pB = 24;
  const w = W - pL - pR, h = height - pT - pB;
  const allV = datasets.flatMap(d => d.values);
  const maxV = Math.max(...allV) * 1.15;
  const tx = i => pL + (i / (labels.length - 1)) * w;
  const ty = v => pT + h - (v / maxV) * h;
  const mkLine = vs => vs.map((v, i) => `${i ? 'L' : 'M'}${tx(i).toFixed(1)},${ty(v).toFixed(1)}`).join(' ');
  const mkArea = vs => `${mkLine(vs)} L${tx(vs.length - 1)},${pT + h} L${pL},${pT + h} Z`;
  const ticks = [0, 500, 1000, 1500].filter(t => t < maxV);

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${height}`} style={{ width: '100%', height }} preserveAspectRatio="none">
        {ticks.map(t => (
          <g key={t}>
            <line x1={pL} y1={ty(t)} x2={W - pR} y2={ty(t)} stroke="#eef0f8" strokeWidth="1" strokeDasharray="3,3" />
            <text x={pL - 6} y={ty(t) + 3} textAnchor="end" fontSize={9} fill="#94a3b8">{t >= 1000 ? `${t / 1000}K` : t}</text>
          </g>
        ))}
        {labels.map((l, i) => (
          <text key={i} x={tx(i)} y={height - 6} textAnchor="middle" fontSize={9} fill="#94a3b8">{l}</text>
        ))}
        {on && datasets.map((ds, di) => (
          <React.Fragment key={di}>
            <defs>
              <linearGradient id={`grad${di}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={ds.color} stopOpacity="0.16" />
                <stop offset="100%" stopColor={ds.color} stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <path d={mkArea(ds.values)} fill={`url(#grad${di})`} />
            <path d={mkLine(ds.values)} fill="none" stroke={ds.color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </React.Fragment>
        ))}
        {on && datasets.map((ds, di) => ds.values.map((v, i) => (
          <circle key={`${di}-${i}`} cx={tx(i)} cy={ty(v)} r={tooltip?.i === i ? 4.5 : 3.2}
            fill={tooltip?.i === i ? ds.color : '#fff'} stroke={ds.color} strokeWidth="2"
            style={{ cursor: 'pointer', transition: 'r .15s' }}
            onMouseEnter={() => setTooltip({ i, vals: datasets.map(d => d.values[i]) })}
            onMouseLeave={() => setTooltip(null)}
          />
        )))}
        {tooltip && <line x1={tx(tooltip.i)} y1={pT} x2={tx(tooltip.i)} y2={pT + h} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="4,3" />}
      </svg>
      {tooltip && (
        <div style={{ position: 'absolute', top: 8, left: `${(tx(tooltip.i) / W) * 100}%`, transform: 'translateX(-50%)',
          background: '#1e293b', color: '#fff', borderRadius: 8, padding: '7px 11px', fontSize: 10.5,
          fontWeight: 600, pointerEvents: 'none', zIndex: 10, whiteSpace: 'nowrap',
          boxShadow: '0 4px 14px rgba(0,0,0,.25)' }}>
          <div style={{ color: '#94a3b8', marginBottom: 4, fontSize: 9.5 }}>{labels[tooltip.i]}</div>
          {datasets.map((ds, di) => (
            <div key={di} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: ds.color, display: 'inline-block' }} />
              {ds.label}: <span style={{ color: ds.color }}>{tooltip.vals[di].toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HorizBar({ label, value, max, color, rank }: { label?: any; value?: any; max?: any; color?: any; rank?: any }) {
  const [on, setOn] = useState(false);
  const [hov, setHov] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 100 + rank * 55); return () => clearTimeout(t); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div style={{ marginBottom: 11 }} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 11, color: hov ? '#1e293b' : '#475569', fontWeight: hov ? 600 : 500, transition: 'color .15s' }}>{label}</span>
        <span style={{ fontSize: 11, fontWeight: 700, color }}>{value.toLocaleString()}</span>
      </div>
      <div style={{ height: 7, background: '#eef0f8', borderRadius: 10, overflow: 'hidden' }}>
        <div style={{
          width: `${on ? Math.min(pct, 100) : 0}%`, height: '100%', background: color, borderRadius: 10,
          transition: `width .7s cubic-bezier(.34,1.56,.64,1) ${rank * .06}s`,
          boxShadow: hov ? `0 0 8px ${color}88` : 'none',
        }} />
      </div>
    </div>
  );
}

function DistrictMap({ districts }: { districts?: any }) {
  const mapRef = useRef(null);
  const instanceRef = useRef(null);
  const markersRef = useRef([]);

  // Create the map once.
  useEffect(() => {
    if (instanceRef.current || !mapRef.current) return;
    const linkEl = document.createElement('link');
    linkEl.rel = 'stylesheet';
    linkEl.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(linkEl);
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => {
      const L = window.L;
      if (!mapRef.current || instanceRef.current) return;
      const map = L.map(mapRef.current, { center: [22.5, 80], zoom: 5, zoomControl: true, scrollWheelZoom: false, attributionControl: false });
      instanceRef.current = map;
      L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', { subdomains: 'abcd', maxZoom: 19 }).addTo(map);
      drawMarkers();
    };
    document.head.appendChild(script);
    return () => { if (instanceRef.current) { instanceRef.current.remove(); instanceRef.current = null; } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw markers whenever the district data (from the API) changes.
  const drawMarkers = () => {
    const L = window.L;
    const map = instanceRef.current;
    if (!L || !map) return;
    markersRef.current.forEach(m => map.removeLayer(m));
    markersRef.current = [];

    const withCoords = (districts || []).filter(d => d.lat != null && d.lng != null);
    if (withCoords.length === 0) return;

    const maxVal = Math.max(...withCoords.map(d => d.value || 0), 1);
    withCoords.forEach(d => {
      const radius = 8 + ((d.value || 0) / maxVal) * 20;
      const marker = L.circleMarker([d.lat, d.lng], { radius, fillColor: d.color, color: '#fff', weight: 2, opacity: 1, fillOpacity: 0.78 }).addTo(map)
        .bindPopup(`<div style="font-family:Inter,sans-serif;min-width:110px"><div style="font-weight:700;font-size:12px;color:#1e293b;margin-bottom:3px">${d.name}</div><div style="font-size:10px;color:#64748b">Consumer Surveys</div><div style="font-size:16px;font-weight:800;color:${d.color}">${(d.value || 0).toLocaleString()}</div></div>`);
      markersRef.current.push(marker);
    });

    const bounds = L.latLngBounds(withCoords.map(d => [d.lat, d.lng]));
    map.fitBounds(bounds, { padding: [24, 24], maxZoom: 9 });
  };

  useEffect(() => {
    if (instanceRef.current && window.L) drawMarkers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [districts]);

  return <div ref={mapRef} style={{ width: '100%', height: '100%', borderRadius: 10, zIndex: 0 }} />;
}

/* ─────────────────────────────────────────────────────────────────────────────
   DATA — fetched live from /api/wfm/dashboard/** (see api/dashboardApi.js).
   Every card below used to read from a hardcoded const (METER_DATA, SP,
   CONTRACTORS, etc) — those are gone; the chart components above are
   UNCHANGED and just receive real data as props instead.
───────────────────────────────────────────────────────────────────────────── */
const EMPTY_TREND = {
  labels: ['', '', '', '', '', '', ''],
  datasets: [
    { label: 'Installation', color: '#4f6ef7', values: [0, 0, 0, 0, 0, 0, 0] },
    { label: 'Survey',       color: '#22c55e', values: [0, 0, 0, 0, 0, 0, 0] },
  ],
};
const EMPTY_KPI_CARD = { value: 0, changePct: '', up: true, sparkline: [0, 0, 0, 0, 0, 0, 0], available: true };
const EMPTY_KPI_SET = {
  todaysInstallations: EMPTY_KPI_CARD,
  todaysSurveys: EMPTY_KPI_CARD,
  todaysApprovals: EMPTY_KPI_CARD,
  pendingApprovals: EMPTY_KPI_CARD,
  syncFailed: { ...EMPTY_KPI_CARD, available: false },
};

// Icon/colour per audit_log `action` value — the API returns raw action codes
// (CREATE/UPDATE/DELETE/APPROVE/REJECT/ASSIGN_CONTRACTOR/STORE_ACCEPT), the
// UI picks the icon, same as the old hardcoded ACTIVITIES mock did per-row.
const ACTION_META = {
  CREATE:            { icon: 'ti-circle-plus',    color: '#4f6ef7' },
  UPDATE:            { icon: 'ti-edit',           color: '#0ea5e9' },
  DELETE:            { icon: 'ti-trash',          color: '#ef4444' },
  APPROVE:           { icon: 'ti-check',          color: '#22c55e' },
  REJECT:            { icon: 'ti-x',              color: '#f97316' },
  ASSIGN_CONTRACTOR: { icon: 'ti-user-check',     color: '#a855f7' },
  STORE_ACCEPT:      { icon: 'ti-package-import', color: '#1a6bff' },
  DEFAULT:           { icon: 'ti-info-circle',    color: '#64748b' },
};

const CARD = {
  background: '#fff',
  borderRadius: 13,
  padding: '14px 16px',
  boxShadow: '0 1px 3px rgba(15,23,42,.06), 0 1px 2px rgba(15,23,42,.04)',
};

const SEL: React.CSSProperties = {
  padding: '6px 26px 6px 10px', border: '1px solid #e2e8f0', borderRadius: 8,
  fontSize: 11.5, outline: 'none', background: '#fff', color: '#374151',
  cursor: 'pointer', appearance: 'none', WebkitAppearance: 'none',
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%2394a3b8'/%3E%3C/svg%3E")`,
  backgroundRepeat: 'no-repeat', backgroundPosition: 'right 9px center',
};

const BADGE = (color) => ({
  fontSize: 9.5, fontWeight: 700, color, background: `${color}18`,
  padding: '2px 7px', borderRadius: 5, display: 'inline-block',
});

const CardTitle = ({ text, sub }: { text?: any; sub?: any }) => (
  <div style={{ marginBottom: 10 }}>
    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.05em', color: '#1e293b', textTransform: 'uppercase' }}>{text}</div>
    {sub && <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 1 }}>{sub}</div>}
  </div>
);

const Legend = ({ data }: { data?: any }) => (
  <div style={{ width: '100%' }}>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0 10px', paddingBottom: 6, borderBottom: '1.5px solid #f1f5f9', marginBottom: 5 }}>
      <span style={{ fontSize: 9.5, fontWeight: 700, color: '#94a3b8', letterSpacing: '.04em', textTransform: 'uppercase' }}>Type</span>
      <span style={{ fontSize: 9.5, fontWeight: 700, color: '#94a3b8', textAlign: 'right' }}>Count</span>
      <span style={{ fontSize: 9.5, fontWeight: 700, color: '#94a3b8', textAlign: 'right', minWidth: 44 }}>Share</span>
    </div>
    {data.map((d, i) => (
      <div key={d.label} style={{
        display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0 10px',
        alignItems: 'center', padding: '5px 0',
        borderBottom: i < data.length - 1 ? '1px solid #f8faff' : 'none',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <span style={{ width: 9, height: 9, borderRadius: 3, background: d.color, flexShrink: 0, display: 'inline-block', boxShadow: `0 0 0 2px ${d.color}22` }} />
          <span style={{ fontSize: 11, color: '#374151', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.label}</span>
        </div>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#0f172a', textAlign: 'right', letterSpacing: '-.01em' }}>{d.value.toLocaleString()}</span>
        <span style={{ fontSize: 10, fontWeight: 700, color: d.color, background: `${d.color}14`, padding: '2px 7px', borderRadius: 5, textAlign: 'center', minWidth: 44, display: 'inline-block' }}>{d.pct}</span>
      </div>
    ))}
  </div>
);

/* ─────────────────────────────────────────────────────────────────────────────
   MAIN
───────────────────────────────────────────────────────────────────────────── */
export default function WfmDashboard() {
  const [dateRange,  setDateRange]  = useState('today');
  const [contractor, setContractor] = useState('');
  const [subCon,     setSubCon]     = useState('');

  const [filterOptions, setFilterOptions] = useState<any>({ contractors: [], subcontractors: [] });

  const [kpiSet,       setKpiSet]       = useState(EMPTY_KPI_SET);
  const [meterType,    setMeterType]    = useState<any[]>([]);
  const [surveyType,   setSurveyType]   = useState<any[]>([]);
  const [workType,     setWorkType]     = useState<any[]>([]);
  const [instStatus,   setInstStatus]   = useState<any[]>([]);
  const [trendData,    setTrendData]    = useState(EMPTY_TREND);
  const [contractors,  setContractors]  = useState<any[]>([]);
  const [activities,   setActivities]   = useState<any[]>([]);
  const [recentMeters, setRecentMeters] = useState<any[]>([]);
  const [districts,    setDistricts]    = useState<any[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');

  // Filter dropdown options — fetched once (contractor list rarely changes mid-session).
  useEffect(() => {
    dashboardApi.filters()
      .then(res => setFilterOptions(res?.data || { contractors: [], subcontractors: [] }))
      .catch(() => {});
  }, []);

  const filter = useMemo(() => ({
    dateRange,
    contractorOrgId: contractor ? Number(contractor) : null,
    subcontractorOrgId: subCon ? Number(subCon) : null,
  }), [dateRange, contractor, subCon]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError('');

    Promise.all([
      dashboardApi.kpis(filter),
      dashboardApi.typeBreakdown(filter),                 // Meter Type / Survey Type / Work Type — same data (see DashboardService)
      dashboardApi.statusBreakdown({ ...filter, dateRange: filter.dateRange || 'lastmonth' }),
      dashboardApi.trend(filter),
      dashboardApi.contractorWorkload({ ...filter, dateRange: filter.dateRange || 'lastmonth' }),
      dashboardApi.recentActivities(filter),
      dashboardApi.recentRecords(filter),
      dashboardApi.districts({ ...filter, dateRange: filter.dateRange || 'lastmonth' }),
    ]).then(([kpiRes, typeRes, statusRes, trendRes, contractorRes, activityRes, recentRes, districtRes]) => {
      if (cancelled) return;
      setKpiSet(kpiRes?.data || EMPTY_KPI_SET);
      setMeterType(typeRes?.data || []);
      setSurveyType(typeRes?.data || []);
      setWorkType(typeRes?.data || []);
      setInstStatus(statusRes?.data || []);
      setTrendData(trendRes?.data || EMPTY_TREND);
      setContractors(contractorRes?.data || []);
      setActivities(activityRes?.data || []);
      setRecentMeters(recentRes?.data || []);
      setDistricts(districtRes?.data || []);
    }).catch(ex => {
      if (!cancelled) setError(ex?.message || 'Failed to load dashboard data.');
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => { cancelled = true; };
  }, [filter]);

  const center = (val, lbl, color = '#1e293b') => (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 18, fontWeight: 800, color, lineHeight: 1 }}>{val}</div>
      <div style={{ fontSize: 9, color: '#94a3b8', marginTop: 2 }}>{lbl}</div>
    </div>
  );

  const meterTypeTotal = meterType.reduce((s, d) => s + (d.value || 0), 0);
  const workTypeTotal  = workType.reduce((s, d) => s + (d.value || 0), 0);
  const instStatusTotal = instStatus.reduce((s, d) => s + (d.value || 0), 0);

  const quick = [
    { label: 'Meters Installed',   value: kpiSet.todaysInstallations.value.toLocaleString(), color: '#4f6ef7', icon: 'ti-device-analytics' },
    { label: 'Surveys Completed',  value: kpiSet.todaysSurveys.value.toLocaleString(),        color: '#22c55e', icon: 'ti-clipboard-check' },
    { label: 'Meters Approved',    value: kpiSet.todaysApprovals.value.toLocaleString(),      color: '#f59e0b', icon: 'ti-circle-check' },
    { label: 'Surveys Pending',    value: kpiSet.pendingApprovals.value.toLocaleString(),     color: '#f97316', icon: 'ti-clock' },
    { label: 'Active Field Users', value: '—', color: '#a855f7', icon: 'ti-users' },
    { label: 'Devices Online',     value: '—', color: '#0ea5e9', icon: 'ti-wifi' },
    { label: 'Sync Success',       value: '—', color: '#22c55e', icon: 'ti-refresh' },
  ];

  const kpiCards = [
    { lbl: "Today's Installations", ...kpiSet.todaysInstallations, color: '#4f6ef7', icon: 'ti-list-check' },
    { lbl: "Today's Surveys",       ...kpiSet.todaysSurveys,       color: '#22c55e', icon: 'ti-circle-check' },
    { lbl: "Today's Approvals",     ...kpiSet.todaysApprovals,     color: '#a855f7', icon: 'ti-shield-check' },
    { lbl: 'Pending Approvals',     ...kpiSet.pendingApprovals,    color: '#f59e0b', icon: 'ti-clock' },
    { lbl: 'Sync Failed (Today)',   ...kpiSet.syncFailed,          color: '#ef4444', icon: 'ti-alert-circle' },
  ];

  return (
    <div style={{ background: '#f5f7fb', minHeight: '100vh' }}>

      {/* ── Filter bar ── */}
      <div style={{ ...CARD, margin: '14px 24px', padding: '12px 16px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'nowrap', overflowX: 'auto' }}>
        <select style={{ ...SEL, minWidth: 160 }} value={contractor} onChange={e => setContractor(e.target.value)}>
          <option value="">All Contractors</option>
          {filterOptions.contractors.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <select style={{ ...SEL, minWidth: 160 }} value={subCon} onChange={e => setSubCon(e.target.value)}>
          <option value="">All Sub Contractors</option>
          {filterOptions.subcontractors.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>

        {/* Date range dropdown */}
        <select style={{ ...SEL, minWidth: 130, fontWeight: 600, color: '#1e293b' }} value={dateRange} onChange={e => setDateRange(e.target.value)}>
          <option value="today">Today</option>
          <option value="lastweek">Last Week</option>
          <option value="lastmonth">Last Month</option>
        </select>

        {loading && <span style={{ fontSize: 11, color: 'var(--text3)' }}><i className="ti ti-loader-2" style={{ marginRight: 4, animation: 'spin .8s linear infinite' }} />Loading…</span>}
        {error && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600 }}><i className="ti ti-alert-triangle" style={{ marginRight: 4 }} />{error}</span>}

        <div style={{ marginLeft: 'auto', flexShrink: 0 }}>
          <button style={{ padding: '7px 18px', background: 'linear-gradient(135deg,#4f6ef7,#3b5cf5)', color: '#fff', border: 'none', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 8px #4f6ef750', display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}>
            <i className="ti ti-download" />Export
          </button>
        </div>
      </div>

      {/* ─── ROW 1 — 5 KPI CARDS ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 12, padding: '0 24px 14px' }}>
        {kpiCards.map(k => (
          <div key={k.lbl} style={{ ...CARD, display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 32, height: 32, borderRadius: 9, background: `${k.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: k.color, fontSize: 15, flexShrink: 0 }}>
                <i className={`ti ${k.icon}`} />
              </div>
              <span style={{ fontSize: 11, color: '#64748b', fontWeight: 500, lineHeight: 1.3 }}>{k.lbl}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <div>
                <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', lineHeight: 1, letterSpacing: '-.02em' }}>
                  {k.available === false ? '—' : k.value.toLocaleString()}
                </div>
                {!!k.changePct && (
                  <div style={{ fontSize: 10, marginTop: 4, display: 'flex', alignItems: 'center', gap: 3 }}>
                    <i className={`ti ti-trending-${k.up ? 'up' : 'down'}`} style={{ color: k.up ? '#22c55e' : '#ef4444', fontSize: 12 }} />
                    <span style={{ color: k.up ? '#22c55e' : '#ef4444', fontWeight: 700 }}>{k.changePct}</span>
                    <span style={{ color: '#94a3b8' }}>vs yesterday</span>
                  </div>
                )}
              </div>
              <Sparkline data={k.sparkline} color={k.color} />
            </div>
          </div>
        ))}
      </div>

      {/* ─── ROW 2 — METER TYPE | SURVEY TYPE | QUICK SUMMARY ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, padding: '0 24px 14px' }}>

        <div style={CARD}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <CardTitle text="Meter Type" sub="All Time Total" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <RingChart data={meterType} size={148} inner={0.54} center={center(meterTypeTotal.toLocaleString(), 'Total')} />
          </div>
          <Legend data={meterType} />
        </div>

        <div style={CARD}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <CardTitle text="Survey Type" sub="All Time Total" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <RingChart data={surveyType} size={148} inner={0.54} center={center(meterTypeTotal.toLocaleString(), 'Total')} />
          </div>
          <Legend data={surveyType} />
        </div>

        <div style={CARD}>
          <CardTitle text="Quick Summary" sub="Today" />
          {quick.map((s, i) => (
            <div key={s.label} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '7px 0',
              borderBottom: i < quick.length - 1 ? '1px solid #f1f5f9' : 'none',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 24, height: 24, borderRadius: 7, background: `${s.color}14`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <i className={`ti ${s.icon}`} style={{ fontSize: 11, color: s.color }} />
                </div>
                <span style={{ fontSize: 11.5, color: '#374151' }}>{s.label}</span>
              </div>
              <span style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>{s.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ─── ROW 3 — TREND | STATUS | CONTRACTOR | WORK TYPE ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 0.85fr 0.85fr 0.9fr', gap: 12, padding: '0 24px 14px' }}>

        <div style={CARD}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 }}>
            <CardTitle text="Installation Trend" sub="" />
          </div>
          <div style={{ display: 'flex', gap: 16, marginBottom: 6 }}>
            {trendData.datasets.map(ds => (
              <div key={ds.label} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#64748b' }}>
                <span style={{ width: 22, height: 3, background: ds.color, borderRadius: 2, display: 'inline-block' }} />
                {ds.label}
              </div>
            ))}
          </div>
          <TrendChart datasets={trendData.datasets} labels={trendData.labels} height={178} />
        </div>

        <div style={CARD}>
          <CardTitle text="Installation Status" sub="This Month" />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <RingChart data={instStatus} size={128} inner={0.52} center={center(instStatusTotal.toLocaleString(), 'Total')} />
            <div style={{ width: '100%' }}>
              {instStatus.map(d => (
                <div key={d.label} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: d.color, flexShrink: 0, display: 'inline-block' }} />
                  <span style={{ fontSize: 10.5, color: '#374151', flex: 1 }}>{d.label}</span>
                  <span style={{ fontSize: 9.5, fontWeight: 700, color: d.color }}>{(d.value || 0).toLocaleString()}</span>
                  <span style={{ fontSize: 9, color: '#94a3b8' }}>({d.pct})</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={CARD}>
          <CardTitle text="Workload by Contractor" sub="This Month" />
          {contractors.length === 0 && !loading && (
            <div style={{ fontSize: 11, color: 'var(--text3)', padding: '8px 0' }}>No contractor-assigned surveys in range</div>
          )}
          {contractors.map((c, i) => (
            <HorizBar key={c.name} label={c.name} value={c.value} max={contractors[0]?.value || 1} color={c.color} rank={i} />
          ))}
        </div>

        <div style={CARD}>
          <CardTitle text="Work Type" sub="Distribution — This Month" />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <RingChart data={workType} size={116} inner={0.50} center={center(workTypeTotal.toLocaleString(), 'Total')} />
            <div style={{ width: '100%' }}>
              {workType.map(d => (
                <div key={d.label} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: d.color, flexShrink: 0, display: 'inline-block' }} />
                  <span style={{ fontSize: 10, color: '#374151', flex: 1 }}>{d.label}</span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: d.color }}>{d.pct}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ─── ROW 4 — ACTIVITIES | METER TABLE | MAP ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: '0.85fr 2fr 1fr', gap: 12, padding: '0 24px 28px' }}>

        <div style={CARD}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <CardTitle text="Recent Activities" sub="" />
          </div>
          {activities.length === 0 && !loading && (
            <div style={{ fontSize: 11, color: 'var(--text3)', padding: '8px 0' }}>No recent activity</div>
          )}
          {activities.map((a, i) => {
            const meta = ACTION_META[a.action] || ACTION_META.DEFAULT;
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0', borderBottom: i < activities.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                <div style={{ width: 30, height: 30, borderRadius: '50%', background: `${meta.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: meta.color, border: `1.5px solid ${meta.color}30` }}>
                  <i className={`ti ${meta.icon}`} style={{ fontSize: 12 }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 11, color: '#1e293b', lineHeight: 1.45 }}>
                    <span style={{ fontWeight: 700 }}>{a.user}</span> {a.actionText}
                  </div>
                  <div style={{ fontSize: 9.5, color: '#94a3b8', marginTop: 2 }}>{a.time}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div style={CARD}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <CardTitle text="Recent Meter Activities" sub="" />
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8faff' }}>
                  {['Meter No.','Consumer No.','Type','Install Status','Survey Status','Contractor','Install Date'].map(h => (
                    <th key={h} style={{ padding: '8px 10px', textAlign: 'left', color: '#64748b', fontWeight: 700, fontSize: 10, borderBottom: '1.5px solid #e8edf5', whiteSpace: 'nowrap', letterSpacing: '.02em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recentMeters.length === 0 && !loading && (
                  <tr><td colSpan={7} style={{ padding: '18px 10px', textAlign: 'center', color: 'var(--text3)', fontSize: 11 }}>No records in range</td></tr>
                )}
                {recentMeters.map((m) => (
                  <tr key={m.no} style={{ transition: 'background .15s' }}
                    onMouseEnter={e => e.currentTarget.style.background = '#f8faff'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={{ padding: '9px 10px', fontWeight: 700, color: '#1e293b', fontSize: 11.5 }}>{m.no}</td>
                    <td style={{ padding: '9px 10px', color: '#374151', fontSize: 11 }}>{m.con}</td>
                    <td style={{ padding: '9px 10px' }}><span style={BADGE('#4f6ef7')}>{m.type}</span></td>
                    <td style={{ padding: '9px 10px' }}><span style={BADGE(m.is === 'Installed' ? '#22c55e' : m.is === 'Rejected' ? '#ef4444' : '#f59e0b')}>{m.is}</span></td>
                    <td style={{ padding: '9px 10px' }}><span style={BADGE(m.ss === 'Completed' ? '#22c55e' : '#f59e0b')}>{m.ss}</span></td>
                    <td style={{ padding: '9px 10px', color: '#374151', fontSize: 10.5, whiteSpace: 'nowrap' }}>{m.cont}</td>
                    <td style={{ padding: '9px 10px', color: '#94a3b8', fontSize: 10, whiteSpace: 'nowrap' }}>{m.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={CARD}>
          <CardTitle text="Installations by District" sub="This Month" />
          <div style={{ height: 180, borderRadius: 10, overflow: 'hidden', marginBottom: 14, border: '1px solid #e8edf5' }}>
            <DistrictMap districts={districts} />
          </div>
          {districts.length === 0 && !loading && (
            <div style={{ fontSize: 11, color: 'var(--text3)', padding: '4px 0' }}>No district data (consumer surveys need a district set)</div>
          )}
          {districts.map(d => (
            <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: d.color, flexShrink: 0, display: 'inline-block' }} />
              <span style={{ fontSize: 11, color: '#374151', flex: 1 }}>{d.name}</span>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: '#0f172a' }}>{(d.value || 0).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes spin { to { transform:rotate(360deg); } }
        .leaflet-popup-content-wrapper { border-radius:10px!important; box-shadow:0 4px 20px rgba(0,0,0,.15)!important; }
        .leaflet-popup-tip { display:none; }
        * { box-sizing: border-box; }
      `}</style>
    </div>
  );
}