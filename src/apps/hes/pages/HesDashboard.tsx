import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { ALERTS, fmtDT } from '../../../shared/utils/mockData';
import { useHesDashboard } from '../hooks/useHesDashboard';
import { useMeterMap } from '../hooks/useMeterMap';
import type { MapMeter } from '../services/meterMapService';
import DeviceListModal from '../components/DeviceListModal';
import { ALL_METERS_LABEL, buildDeviceListRequest } from '../services/hesDashboardService';
import type { DeviceListSelection, DonutSegment, DonutStatus } from '../types/hesDashboard.types';

// ─── KPI symbols ──────────────────────────────────────────────────────────────
const METER_BODY = 'M5 3h14a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM7 6h10v5H7z';
const KPI_SYMBOLS = {
  total:    'M8 6V3h13v14h-3M3 7h13v14H3zM6 10h7v4H6zM7 18h1M11 18h1',        // stack of meters
  single:   METER_BODY + 'M12 14v5M10.500 15.500L12 14',                      // meter with one phase
  three:    METER_BODY + 'M8 14v5M12 14v5M16 14v5',                           // meter with three phases
  ht:       'M8 22l3-20h2l3 20M4 6h16M6 11h12M9 17l6-6M15 17l-6-6M4 6v3M20 6v3', // high-voltage pylon
  ct:       'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2 12h7M15 12h7', // current transformer
  active:   METER_BODY + 'M8.500 16.500l2.500 2.500 4.500-5',
  inactive: METER_BODY + 'M9 14l6 5M15 14l-6 5',
  comm:     'M12 12v10M8 22h8M12 10a1 1 0 1 0 0 2 1 1 0 0 0 0-2M8.500 14a4.500 4.500 0 0 1 0-6M15.500 8a4.500 4.500 0 0 1 0 6M5.500 17a9 9 0 0 1 0-12M18.500 5a9 9 0 0 1 0 12', // tower signal
};

// ─── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ icon, label, value, sub, subClass, colorClass }: { icon?: any; label?: any; value?: any; sub?: any; subClass?: any; colorClass?: any }) {
  return (
    <div className="kpi">
      <div className={`kpi-icon ${colorClass}`}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={icon} />
        </svg>
      </div>
      <div>
        <div className="kpi-label">{label}</div>
        <div className="kpi-val">{value}</div>
        {sub && <div className={`kpi-sub ${subClass || ''}`}>{sub}</div>}
      </div>
    </div>
  );
}

// Formats an API count; null means "not available" (loading / error / empty).
const fmtCount = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString());

// ─── Donut Chart (SVG) ────────────────────────────────────────────────────────
function DonutChart({ data, title, onSelect }: { data: DonutSegment[]; title?: any; onSelect?: (status: DonutStatus) => void }) {
  const unavailable = data.every(d => d.count == null);
  const clickable = !!onSelect && !unavailable;
  // Center total is always the sum of the displayed segments.
  const total = data.reduce((s, d) => s + (d.count ?? 0), 0);
  const COLORS = ['#22c55e', '#ef4444', '#f59e0b', '#94a3b8'];
  let offset = 0;
  const r = 38, cx = 45, cy = 45, circ = 2 * Math.PI * r;

  return (
    <div className="donut-cell">
      <div className="donut-cell-title">{title}</div>
      <div className="donut-canvas-wrap">
        <svg viewBox="0 0 90 90" width="90" height="90">
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f1f5f9" strokeWidth="10" />
          {data.map((d, i) => {
            const pct = total ? (d.count ?? 0) / total : 0;
            const dash = pct * circ;
            const el = (
              <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={COLORS[i]}
                strokeWidth="10"
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={-offset * circ}
                strokeLinecap="butt"
                style={{ transform: 'rotate(-90deg)', transformOrigin: '45px 45px', cursor: clickable ? 'pointer' : undefined }}
                onClick={clickable ? () => onSelect!(d.label) : undefined}
              >
                {clickable && <title>{`${d.label}: ${fmtCount(d.count)} – click to view devices`}</title>}
              </circle>
            );
            offset += pct;
            return el;
          })}
        </svg>
        <div className="donut-center">
          <div className="dc-val">{unavailable ? '—' : total.toLocaleString()}</div>
          <div className="dc-sub">meters</div>
        </div>
      </div>
      <div className="donut-stats">
        {data.map((d, i) => (
          <div className="ds-row" key={i}
            role={clickable ? 'button' : undefined}
            tabIndex={clickable ? 0 : undefined}
            aria-label={clickable ? `${title} ${d.label}: ${fmtCount(d.count)} – view devices` : undefined}
            style={clickable ? { cursor: 'pointer' } : undefined}
            onClick={clickable ? () => onSelect!(d.label) : undefined}
            onKeyDown={clickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect!(d.label); } } : undefined}
          >
            <div className="ds-dot" style={{ background: COLORS[i] }}></div>
            <span>{d.label}</span>
            <span className="ds-count">{fmtCount(d.count)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Device type marker config ─────────────────────────────────────────────────
const DEVICE_ICONS = {
  'Single Phase': { bg: '#1a6bff', border: '#1250cc', square: false },
  'Three Phase':  { bg: '#7c3aed', border: '#5b21b6', square: true  },
  'HT Meter':     { bg: '#d97706', border: '#b45309', square: false },
  'CT Meter':     { bg: '#0d9488', border: '#0f766e', square: false },
};
const STATUS_COLORS = {
  'Success':          '#16a34a',
  'Failure':         '#ef4444',
  'Inactive':        '#f59e0b',
  'Never': '#94a3b8',
};

// ─── Map popup & filters ──────────────────────────────────────────────────────
/** API text goes into popup HTML, so it must be escaped. */
const esc = (v: unknown) =>
  String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function popupHtml(m: MapMeter, typeColor: string, statusColor: string) {
  const rows: [string, string][] = [
    ['Consumer Name', m.consumer], ['Meter / Device No.', m.device], ['CRN', m.crn], ['Substation', m.substation], ['Feeder', m.feeder],
    ['Sub-Division', m.subdivision], ['DT', m.dt], ['Status', m.status], ['NIC IP', m.nicIp],
    ['Location', `${m.lat}, ${m.lng}`],
  ];
  return `
    <div style="font-family:'Inter',sans-serif;font-size:12px;min-width:220px;">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #f1f3f8;">
        <div style="width:30px;height:30px;border-radius:8px;background:${typeColor};display:flex;align-items:center;justify-content:center;flex-shrink:0;">
          <i class="ti ti-bolt" style="font-size:15px;color:#fff;"></i>
        </div>
        <div>
          <div style="font-weight:700;font-size:13px;color:#1a1d2e;">${esc(m.device)}</div>
          <div style="color:#9aa0b8;font-size:10px;">${esc(m.type)}</div>
        </div>
      </div>
      ${rows.map(([k, v]) => `
        <div style="display:flex;justify-content:space-between;gap:10px;padding:3px 0;font-size:11px;border-bottom:1px solid #f8f9fc;">
          <span style="color:#9aa0b8;white-space:nowrap;">${k}</span>
          <span style="font-weight:600;text-align:right;word-break:break-word;color:${k === 'Status' && v ? statusColor : '#1a1d2e'};">${esc(v || '—')}</span>
        </div>`).join('')}
    </div>`;
}

type AreaKey = 'substation' | 'feeder' | 'subdivision';
const AREA_FILTERS: { key: AreaKey; label: string; all: string }[] = [
  { key: 'subdivision', label: 'Sub-Division', all: 'All Sub-Divisions' },
  { key: 'substation',  label: 'Substation',   all: 'All Substations' },
  { key: 'feeder',      label: 'Feeder',       all: 'All Feeders' },
];
const NO_AREA: Record<AreaKey, string> = { substation: '', feeder: '', subdivision: '' };

// ─── Network pins: Sub-Division → Substation → Feeder → Consumer ──────────────
const LEVELS: { key: AreaKey | 'consumer'; label: string; color: string; size: number; path: string }[] = [
  { key: 'subdivision', label: 'Sub-Division', color: '#be123c', size: 24,
    path: 'M3 21h18M5 21V7l7-4 7 4v14M9 10h1M14 10h1M9 14h1M14 14h1M10 21v-3h4v3' },
  { key: 'substation', label: 'Substation', color: '#4338ca', size: 22,
    path: 'M7 21l4-18h2l4 18M4 7h16M6 11h12M8 17l7.500-6M16 17L8.500 11' },
  { key: 'feeder', label: 'Feeder', color: '#ea580c', size: 20, path: 'M13 2L4 14h7l-1 8 9-12h-7z' },
  { key: 'consumer', label: 'Consumer', color: '#1a6bff', size: 17,
    path: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.700c.6.500 1 1.200 1 2.300h6c0-1.100.4-1.800 1-2.300A7 7 0 0 0 12 2z' },
];

const symbol = (path: string, size: number) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;

/** Location pin with a symbol inside; the tip of the pin sits on the coordinate. */
function pinIcon(L: any, level: number, color: string, statusColor?: string) {
  const { size, path } = LEVELS[level];
  const h = Math.round(size * 1.3);
  const inner = Math.round(size * 0.55);
  const html = `
    <div style="position:relative;width:${size}px;height:${h}px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));cursor:pointer;">
      <svg width="${size}" height="${h}" viewBox="0 0 30 39"><path d="M15 38C15 38 1 23.500 1 15a14 14 0 1 1 28 0c0 8.500-14 23-14 23z" fill="${color}" stroke="#fff" stroke-width="1.5"/></svg>
      <div style="position:absolute;top:${Math.round((size - inner) / 2)}px;left:${Math.round((size - inner) / 2)}px;line-height:0;">${symbol(path, inner)}</div>
      ${statusColor ? `<div style="position:absolute;top:0;right:0;width:6px;height:6px;border-radius:50%;background:${statusColor};border:1.500px solid #fff;"></div>` : ''}
    </div>`;
  return L.divIcon({ html, className: '', iconSize: [size, h], iconAnchor: [size / 2, h], popupAnchor: [0, -h], tooltipAnchor: [0, -h] });
}

/** Popup listing every meter behind a pin, with search and an optional drill-down button. */
function meterListPopup(title: string, subtitle: string, list: MapMeter[], onExpand?: () => void) {
  const LIMIT = 50;
  const box = document.createElement('div');
  box.style.cssText = "font-family:'Inter',sans-serif;font-size:11px;width:240px;color:#1a1d2e;";
  box.innerHTML = `
    <div style="font-weight:700;font-size:13px;">${esc(title)}</div>
    <div style="color:#9aa0b8;margin-bottom:6px;">${esc(subtitle)} · ${list.length.toLocaleString()} meter(s)</div>
    ${onExpand ? '<button type="button" class="btn-sm" style="margin-bottom:6px;">Show connected nodes</button>' : ''}
    <input type="search" placeholder="Search name, meter no., CRN or IP" aria-label="Search meters"
      style="box-sizing:border-box;width:100%;padding:4px 8px;margin-bottom:4px;border:1px solid #e2e8f0;border-radius:6px;font-size:11px;" />
    <div style="max-height:170px;overflow-y:auto;"></div>`;
  const results = box.querySelector('div[style*="overflow-y"]') as HTMLDivElement;

  const render = (query: string) => {
    const q = query.trim().toLowerCase();
    const found = q ? list.filter(m => `${m.consumer} ${m.device} ${m.crn} ${m.nicIp}`.toLowerCase().includes(q)) : list;
    results.innerHTML = found.slice(0, LIMIT).map(m => `
      <div style="padding:6px 0;border-bottom:1px solid #f1f3f8;line-height:1.5;word-break:break-word;">
        <div style="font-weight:700;">${esc(m.consumer || '—')}</div>
        <div>Meter No: <b>${esc(m.device || '—')}</b> · ${esc(m.type)}</div>
        <div>CRN: ${esc(m.crn || '—')}</div>
        <div>IP: ${esc(m.nicIp || '—')}</div>
        <div>Location: ${m.lat == null ? '—' : `${m.lat}, ${m.lng}`}</div>
        <div style="color:#9aa0b8;">${esc([m.subdivision, m.substation, m.feeder].filter(Boolean).join(' / ') || '—')}</div>
      </div>`).join('')
      + (found.length > LIMIT ? `<div style="padding:6px 0;color:#9aa0b8;">Showing ${LIMIT} of ${found.length.toLocaleString()}. Search to find others.</div>` : '')
      + (found.length ? '' : '<div style="padding:6px 0;color:#9aa0b8;">No matching meter.</div>');
  };
  render('');
  box.querySelector('input')!.addEventListener('input', e => render((e.target as HTMLInputElement).value));
  if (onExpand) box.querySelector('button')!.addEventListener('click', onExpand);
  return box;
}

interface NetNode {
  level: number; name: string; parent: string | null; path: Partial<Record<AreaKey, string>>;
  list: MapMeter[]; children: Set<string>; lat: number; lng: number; points: number;
}

/** Popups scroll inside the map and stay clear of the symbol key. */
const POPUP = { maxWidth: 270, maxHeight: 280, className: 'meter-popup', autoPanPaddingTopLeft: [10, 10], autoPanPaddingBottomRight: [120, 40] };

// ─── Map Component ────────────────────────────────────────────────────────────
function MeterMap({ selectedPeriod, onPeriodChange, selectedMeterType, onMeterTypeChange, summary, deviceTypeCounts }: {
  selectedPeriod: string; onPeriodChange: (period: string) => void;
  selectedMeterType: string; onMeterTypeChange: (type: string) => void;
  /** API communication counts (Success/Failure/Inactive/Never) for the selected period & meter type. */
  summary: DonutSegment[];
  /** API meter counts per device type for the selected period & meter type (null = unavailable). */
  deviceTypeCounts: Record<string, number | null>;
}) {
  const mapRef     = useRef(null);
  const cardRef    = useRef<HTMLDivElement>(null);
  const [nativeFull, setNativeFull] = useState(false); // browser Fullscreen API active
  const [cssFull,    setCssFull]    = useState(false); // fallback when the API is unavailable/blocked
  const isFull = nativeFull || cssFull;
  const leafletRef = useRef(null);
  const markersRef = useRef([]);
  const canvasRef = useRef(null);

  const PERIODS = ['Today', 'Yesterday', 'Last Week', 'Last Month'];
  const TYPES = ['All', 'Single Phase', 'Three Phase', 'HT Meter', 'CT Meter'];

  // Meter locations from the dashboardDetails API (cached in IndexedDB).
  const { meters, loading, error, retry } = useMeterMap();
  const [area, setArea] = useState(NO_AREA);

  const byType = useMemo(
    () => meters.filter(m => selectedMeterType === 'All' || m.type === selectedMeterType),
    [meters, selectedMeterType],
  );
  const matches = (m: MapMeter, skip?: AreaKey) =>
    AREA_FILTERS.every(f => f.key === skip || !area[f.key] || m[f.key] === area[f.key]);
  const filtered = useMemo(() => byType.filter(m => matches(m)), [byType, area]); // eslint-disable-line
  const located = useMemo(() => filtered.filter(m => m.lat != null), [filtered]);
  // Each dropdown lists only values that fit the other selections.
  const areaOptions = useMemo(
    () => AREA_FILTERS.map(f => {
      const values = new Set(byType.filter(m => matches(m, f.key)).map(m => m[f.key]).filter(Boolean));
      if (area[f.key]) values.add(area[f.key]);
      return [...values].sort();
    }),
    [byType, area], // eslint-disable-line
  );
  const noLocation = filtered.length - located.length;

  // Full screen: native Fullscreen API on the map card, CSS overlay as fallback.
  useEffect(() => {
    const onChange = () => setNativeFull(document.fullscreenElement === cardRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  useEffect(() => {
    if (!cssFull) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setCssFull(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [cssFull]);
  // Leaflet must recalculate its size whenever the container size changes.
  useEffect(() => {
    const t = setTimeout(() => leafletRef.current?.invalidateSize(), 150);
    return () => clearTimeout(t);
  }, [isFull]);
  const toggleFullScreen = async () => {
    const el = cardRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (cssFull) setCssFull(false);
      else if (el.requestFullscreen) await el.requestFullscreen();
      else setCssFull(true);
    } catch {
      setCssFull(c => !c); // browser refused native fullscreen → use the overlay
    }
  };

  // Init map once
  useEffect(() => {
    if (!window.L || leafletRef.current) return;
    const L = window.L;
    const map = L.map(mapRef.current, { zoom: 11, center: [28.45, 77.55] });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
    }).addTo(map);
    leafletRef.current = map;
    canvasRef.current = L.canvas({ padding: 0.5 });
    setTimeout(() => map.invalidateSize(), 400);
    return () => { if (leafletRef.current) { leafletRef.current.remove(); leafletRef.current = null; } };
  }, []);

  // How deep the network is drawn: small result → everything, otherwise follow the selection.
  const maxLevel = located.length <= 300 || area.substation || area.feeder ? 3 : area.subdivision ? 2 : 1;

  // Draw connected pins (client side only – no API call).
  // Sub-Division / Substation / Feeder have no coordinates in the API, so each is
  // placed at the average position of its meters. Lines show connections, not cable routes.
  useEffect(() => {
    const map = leafletRef.current;
    if (!map || !window.L) return;
    const L = window.L;
    const renderer = canvasRef.current;

    markersRef.current.forEach(mk => mk.remove());
    markersRef.current = [];
    const add = (layer: any) => { layer.addTo(map); markersRef.current.push(layer); };

    const nodes = new Map<string, NetNode>();
    const leaves: { m: MapMeter; parent: string | null }[] = [];
    filtered.forEach(m => {
      let parent: string | null = null;
      let id = '';
      const path: Partial<Record<AreaKey, string>> = {};
      for (let level = 0; level < 3; level++) {
        const key = LEVELS[level].key as AreaKey;
        const name = m[key];
        id += `|${name}`;
        if (!name) continue; // missing level → link straight to the level above
        path[key] = name;
        if (level > maxLevel) continue;
        const nodeId = `${level}${id}`;
        let node = nodes.get(nodeId);
        if (!node) {
          node = { level, name, parent, path: { ...path }, list: [], children: new Set(), lat: 0, lng: 0, points: 0 };
          nodes.set(nodeId, node);
          if (parent) nodes.get(parent)!.children.add(nodeId);
        }
        node.list.push(m);
        if (m.lat != null) { node.lat += m.lat; node.lng += m.lng!; node.points += 1; }
        parent = nodeId;
      }
      // Meters without any area are always shown, so none disappear.
      if (m.lat != null && (maxLevel === 3 || !parent)) leaves.push({ m, parent });
    });

    // Lift parent pins slightly so they do not sit on top of their children.
    const lats = located.map(m => m.lat!);
    const lngs = located.map(m => m.lng!);
    const span = lats.length
      ? Math.max(0.002, lats.reduce((x, y) => Math.max(x, y)) - lats.reduce((x, y) => Math.min(x, y)),
          lngs.reduce((x, y) => Math.max(x, y)) - lngs.reduce((x, y) => Math.min(x, y)))
      : 0;
    const position = new Map<string, [number, number]>();
    nodes.forEach((n, id) => {
      if (n.points) position.set(id, [n.lat / n.points + span * 0.04 * (3 - n.level), n.lng / n.points]);
    });

    const link = (from: string | null, to: [number, number], level: number) => {
      const start = from ? position.get(from) : undefined;
      if (!start) return;
      add(L.polyline([start, to], { renderer, color: LEVELS[level].color, weight: level === 3 ? 1 : 2.5, opacity: level === 3 ? 0.45 : 0.75, dashArray: level === 3 ? '4 4' : undefined, interactive: false }));
    };
    nodes.forEach((n, id) => { const at = position.get(id); if (at) link(n.parent, at, n.level); });
    leaves.forEach(({ m, parent }) => link(parent, [m.lat!, m.lng!], 3));

    nodes.forEach((n, id) => {
      const at = position.get(id);
      if (!at) return;
      const marker = L.marker(at, { icon: pinIcon(L, n.level, LEVELS[n.level].color), zIndexOffset: (3 - n.level) * 1000 });
      marker.bindTooltip(
        `<b>${esc(n.name)}</b><br>${LEVELS[n.level].label} · ${n.list.length.toLocaleString()} meters`
        + (n.children.size ? `<br>${n.children.size} connected ${n.children.size === 1 ? 'node' : 'nodes'}` : ''),
        { direction: 'top' },
      );
      // Click a pin → details of all its meters; the button opens its connected nodes.
      const canExpand = (area.substation || area.feeder ? 3 : area.subdivision ? 2 : 1) <= n.level + 1 && maxLevel < 3;
      marker.bindPopup(
        () => meterListPopup(n.name, LEVELS[n.level].label, n.list,
          canExpand ? () => { map.closePopup(); setArea({ ...NO_AREA, ...n.path }); } : undefined),
        POPUP,
      );
      marker.on('popupopen', () => marker.closeTooltip());
      add(marker);
    });

    // Thousands of HTML pins would freeze the page → draw large sets as canvas dots.
    const useCanvas = leaves.length > 1500;
    // Meters sharing one location would hide each other → one pin that lists them all.
    const spots = new Map<string, MapMeter[]>();
    leaves.forEach(({ m }) => {
      const spot = `${m.lat},${m.lng}`;
      const same = spots.get(spot);
      if (same) same.push(m); else spots.set(spot, [m]);
    });
    spots.forEach(same => {
      const m = same[0];
      const di = DEVICE_ICONS[m.type] || DEVICE_ICONS['Single Phase'];
      const sc = STATUS_COLORS[m.status] || '#94a3b8';
      const marker = useCanvas
        ? L.circleMarker([m.lat, m.lng], { renderer, radius: 4, weight: 1.5, color: di.border, fillColor: di.bg, fillOpacity: 0.9 })
        : L.marker([m.lat, m.lng], { icon: pinIcon(L, 3, di.bg, sc) });
      marker.bindPopup(
        () => same.length > 1 ? meterListPopup('Meters at this location', `${m.lat}, ${m.lng}`, same) : popupHtml(m, di.bg, sc),
        POPUP,
      );
      add(marker);
    });

    const bounds = [...position.values(), ...leaves.map(({ m }) => [m.lat!, m.lng!] as [number, number])];
    if (bounds.length) map.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 });
  }, [located]); // eslint-disable-line

  // Summary percentages are relative to the displayed API segments.
  const summaryTotal = summary.reduce((sum, s) => sum + (s.count ?? 0), 0);
  const pct = (n: number | null) => (n == null || !summaryTotal ? 0 : ((n / summaryTotal) * 100).toFixed(0));

  return (
    <div
      className="map-card"
      ref={cardRef}
      style={isFull ? {
        display: 'flex', flexDirection: 'column', borderRadius: 0,
        ...(cssFull ? { position: 'fixed', inset: 0, zIndex: 9999, width: '100vw', height: '100vh' } : { width: '100%', height: '100%' }),
      } : undefined}
    >
      {/* Header */}
      <div className="map-card-head">
        <h3><i className="ti ti-map-pin" style={{ marginRight: 6, color: 'var(--accent)' }}></i>
          Meter Installation Map
          <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text3)', background: 'var(--bg3)', padding: '1px 8px', borderRadius: 20, marginLeft: 8 }}>
            {loading ? 'Loading…' : `${filtered.length.toLocaleString()} devices`}
          </span>
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }}>
          {AREA_FILTERS.map((f, i) => (
            // "map-filters" reuses the Day Wise / Meter Type dropdown style; its panel box is switched off.
            <div key={f.key} className="map-filters" style={{ display: 'block', width: 140, minWidth: 0, height: 'auto', flex: '0 0 auto', padding: 0, margin: 0, border: 'none', background: 'transparent', overflow: 'visible' }}>
              <select aria-label={`${f.label} filter`} value={area[f.key]} style={{ width: '100%' }}
                onChange={e => setArea(prev => ({ ...prev, [f.key]: e.target.value }))}>
                <option value="">{f.all}</option>
                {areaOptions[i].map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
          ))}
          <button className="btn-sm" onClick={() => { onMeterTypeChange('All'); onPeriodChange('Today'); setArea(NO_AREA); }}>
            <i className="ti ti-focus-2"></i> Reset
          </button>
        </div>
      </div>

      {/* Map + Filter sidebar (matching HTML layout) */}
      <div className="map-wrap" style={isFull ? { flex: 1, height: 'auto', minHeight: 0 } : undefined}>
        {/* Leaflet map takes remaining space */}
        <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
          <div ref={mapRef} id="meter-map" style={{ flex: 1, minHeight: 0, zIndex: 0 }}></div>
          {/* Pin symbol key */}
          <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 500, display: 'flex', flexDirection: 'column', gap: 4, padding: '6px 8px', background: '#fff', border: '1px solid var(--border)', borderRadius: 8, fontSize: 10, color: 'var(--text2)' }}>
            {LEVELS.map(l => (
              <div key={l.key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 16, height: 16, borderRadius: '50%', background: l.color }}
                  dangerouslySetInnerHTML={{ __html: symbol(l.path, 10) }} />
                {l.label}
              </div>
            ))}
          </div>
          {(loading || error || noLocation > 0 || !filtered.length || maxLevel < 3) && (
            <div role="status" style={{ position: 'absolute', left: 8, bottom: 8, right: 8, zIndex: 500, display: 'flex', alignItems: 'center', gap: 8, width: 'fit-content', padding: '5px 10px', background: '#fff', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11, color: error ? 'var(--danger)' : 'var(--text2)' }}>
              <span>
                {loading ? 'Loading meter locations…'
                  : error ? error
                  : !filtered.length ? 'No meters match these filters.'
                  : maxLevel < 3 ? 'Click a pin to see its meters and connected nodes.'
                  : `${noLocation.toLocaleString()} meter(s) have no valid location.`}
              </span>
              {error && <button className="btn-sm" onClick={retry}><i className="ti ti-refresh"></i> Retry</button>}
            </div>
          )}
        </div>

        {/* Filter panel on the right — matching .map-filters from HTML */}
        <div className="map-filters">
          <div>
            <div className="mf-label">Day Wise</div>
            <select aria-label="Day wise filter" value={selectedPeriod} onChange={e => onPeriodChange(e.target.value)}>
              {PERIODS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <div className="mf-label">Meter Type</div>
            <select value={selectedMeterType} onChange={e => onMeterTypeChange(e.target.value)}>
              {TYPES.map(type => <option key={type} value={type}>{type === 'All' ? 'All Types' : type}</option>)}
            </select>
          </div>
          {/* Mini stat summary */}
          <div style={{ marginTop: 4, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <div className="mf-label" style={{ marginBottom: 6 }}>Summary</div>
            {summary.map(s => ({ label: s.label, count: s.count, color: STATUS_COLORS[s.label] })).map(s => (
              <div key={s.label} style={{ marginBottom: 5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, marginBottom: 2 }}>
                  <span style={{ color: 'var(--text2)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.color, display: 'inline-block' }}></span>
                    {s.label}
                  </span>
                  <span style={{ fontWeight: 700, color: 'var(--text)' }}>{fmtCount(s.count)}</span>
                </div>
                <div style={{ height: 3, background: '#f1f5f9', borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${pct(s.count)}%`, background: s.color, borderRadius: 2, transition: 'width .4s' }}></div>
                </div>
              </div>
            ))}
          </div>

          {/* Device type legend */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <div className="mf-label" style={{ marginBottom: 6 }}>Device Types</div>
            {Object.entries(DEVICE_ICONS).map(([type, di]: any[]) => {
              const cnt = deviceTypeCounts[type] ?? null;
              return (
                <div key={type} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, fontSize: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <div style={{ width: 9, height: 9, borderRadius: di.square ? 2 : '50%', background: di.bg, flexShrink: 0 }}></div>
                    <span style={{ color: 'var(--text2)' }}>{type}</span>
                  </div>
                  <span style={{ fontWeight: 600, color: 'var(--text)' }}>{fmtCount(cnt)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer legend */}
      <div className="map-footer">
        {Object.entries(STATUS_COLORS).map(([s, c]: any[]) => (
          <div className="map-leg" key={s}>
            <div className="map-leg-dot" style={{ background: c }}></div> {s}
          </div>
        ))}
        <div
          className="map-view-btn"
          style={{ marginLeft: 'auto' }}
          role="button"
          tabIndex={0}
          aria-pressed={isFull}
          onClick={toggleFullScreen}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFullScreen(); } }}
        >
          <i className={`ti ${isFull ? 'ti-minimize' : 'ti-maximize'}`} style={{ fontSize: 12 }}></i> {isFull ? 'Exit Full Screen' : 'View Full Screen'}
        </div>
      </div>
    </div>
  );
}

// ─── Main Dashboard ────────────────────────────────────────────────────────────
export default function HesDashboard() {
  const navigate = useNavigate();

  // Day-wise + Meter Type live here (single source of truth); the hook owns the
  // API request, loading/error state and the period-based field mapping.
  const {
    period: selectedPeriod, setPeriod: setSelectedPeriod,
    meterType: selectedMeterType, setMeterType: setSelectedMeterType,
    status, isLoading, error, kpis, donuts, retry,
    deviceTypeRows, deviceTypeStatus,
  } = useHesDashboard();

  // Donut segment / legend row clicked → device-list modal.
  const [listSel, setListSel] = useState<DeviceListSelection | null>(null);

  const pctOfTotal = (n: number | null) =>
    n == null || !kpis.total ? undefined : `${((n / kpis.total) * 100).toFixed(2)}%`;

  const typesLoading = deviceTypeStatus === 'loading';
  // Comm. % = Active / (Active + Inactive). Rounded DOWN so 88,360 of 88,376 shows
  // 99.9% (not 100.0%); only a table with zero inactive meters can show 100%.
  // Using Active + Inactive also keeps it within 0–100 even when the separate
  // Total field disagrees with the Active sum.
  const commPct = (active: number | null, inactive: number | null) => {
    if (active == null || inactive == null || active + inactive === 0) return null;
    return Math.floor((active / (active + inactive)) * 1000 + 1e-9) / 10;
  };

  return (
    <div>
      {/* ── API status banner (layout below is unchanged) ── */}
      {status === 'error' && (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', marginBottom: 12, border: '1px solid var(--danger)', borderRadius: 8, background: '#fef2f2', color: 'var(--danger)', fontSize: 12 }}>
          <i className="ti ti-alert-circle"></i>
          <span style={{ flex: 1 }}>{error?.code === 'FORBIDDEN' ? '' : 'Unable to load dashboard data. '}{error?.message}</span>
          {(error?.code === 'NO_SESSION' || error?.code === 'SESSION_EXPIRED' || error?.code === 'UNAUTHORIZED') && (
            <button className="btn-sm" onClick={() => navigate('/login')}><i className="ti ti-login"></i> Log in</button>
          )}
          <button className="btn-sm" onClick={retry}><i className="ti ti-refresh"></i> Retry</button>
        </div>
      )}
      {status === 'empty' && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', marginBottom: 12, border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text2)', fontSize: 12 }}>
          <i className="ti ti-info-circle"></i>
          <span style={{ flex: 1 }}>No dashboard data was returned for {selectedMeterType === 'All' ? 'all meter types' : selectedMeterType}.</span>
          <button className="btn-sm" onClick={retry}><i className="ti ti-refresh"></i> Retry</button>
        </div>
      )}

      {/* ── KPI Row ── */}
      <div className="stat-row" aria-busy={isLoading} style={isLoading ? { opacity: 0.6 } : undefined}>
        <KpiCard icon={KPI_SYMBOLS.total} label="Total Meters"    value={fmtCount(kpis.total)}       sub="All Installed Meters"  colorClass="ic-blue"   />
        <KpiCard icon={KPI_SYMBOLS.single} label="Single Phase"    value={fmtCount(kpis.singlePhase)} sub="Meters"                colorClass="ic-orange" />
        <KpiCard icon={KPI_SYMBOLS.three} label="Three Phase"     value={fmtCount(kpis.threePhase)}  sub="Meters"                colorClass="ic-yellow" />
        <KpiCard icon={KPI_SYMBOLS.ht} label="HT Meters"       value={fmtCount(kpis.ht)}          sub="Meters"                colorClass="ic-teal"   />
        <KpiCard icon={KPI_SYMBOLS.ct} label="CT Meters"       value={fmtCount(kpis.ct)}          sub="Meters"                colorClass="ic-purple" />
        <KpiCard icon={KPI_SYMBOLS.active} label="Active Meters"   value={fmtCount(kpis.active)}      sub={pctOfTotal(kpis.active)}   subClass="green" colorClass="ic-green"  />
        <KpiCard icon={KPI_SYMBOLS.inactive} label="Inactive Meters" value={fmtCount(kpis.inactive)}    sub={pctOfTotal(kpis.inactive)} subClass="red"   colorClass="ic-red"   />
        <KpiCard icon={KPI_SYMBOLS.comm} label="Comm. Devices"   value={fmtCount(kpis.commDevices)} sub="All Devices"        colorClass="ic-sky"    />
      </div>

      {/* ── Mid Row: Map (left) + Comm Status (right) — matching HTML grid ── */}
      <div className="mid-row">
        {/* MAP */}
        <MeterMap
          selectedPeriod={selectedPeriod}
          onPeriodChange={setSelectedPeriod}
          selectedMeterType={selectedMeterType}
          onMeterTypeChange={setSelectedMeterType}
          summary={donuts[0].segments}
          deviceTypeCounts={{
            'Single Phase': kpis.singlePhase,
            'Three Phase':  kpis.threePhase,
            'HT Meter':     kpis.ht,
            'CT Meter':     kpis.ct,
          }}
        />

        {/* COMM STATUS */}
        <div className="comm-card">
          <div className="comm-card-head">
            <h3>Communication Status <i className="ti ti-info-circle" style={{ fontSize: 13, color: 'var(--text3)' }}></i></h3>
          </div>
          <div className="donuts-grid" aria-busy={isLoading} style={isLoading ? { opacity: 0.6 } : undefined}>
            {donuts.map(z => (
              <DonutChart key={z.title} title={z.title} data={z.segments}
                onSelect={status => setListSel({ chartTitle: z.title, prefix: z.prefix, status })} />
            ))}
          </div>
        </div>
      </div>

      {/* ── Bottom Row ── */}
      <div className="bot-row">
        {/* Recent Alerts */}
        <div className="section-card">
          <div className="section-head">
            <h3>Recent Alerts</h3>
            <button className="view-all" onClick={() => navigate('/hes/alerts')}>View All</button>
          </div>
          <table className="alerts-table">
            <thead>
              <tr><th></th><th>Time</th><th>Meter No.</th><th>Message</th><th>Type</th><th>Status</th></tr>
            </thead>
            <tbody>
              {ALERTS.slice(0, 6).map(a => (
                <tr key={a.id}>
                  <td><div className={`alert-icon-wrap ${a.severity === 'Critical' ? 'ai-red' : 'ai-orange'}`}><i className="ti ti-alert-triangle" style={{ fontSize: 12 }}></i></div></td>
                  <td style={{ fontSize: 10 }}>{fmtDT(a.time)}</td>
                  <td style={{ color: 'var(--accent)', cursor: 'pointer', fontWeight: 500 }} onClick={() => navigate('/hes/device-search')}>{a.meterNo}</td>
                  <td>{a.message}</td>
                  <td><span className="pill pill-blue">{a.type}</span></td>
                  <td><span className={`pill ${a.status === 'Active' ? 'pill-red' : 'pill-green'}`}>{a.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Devices by Type */}
        <div className="section-card">
          <div className="section-head">
            <h3>All Devices by Type</h3>
            <button className="view-all" onClick={() => navigate('/hes/devices')}>View All Devices</button>
          </div>
          <table className="data-table">
            <thead><tr><th>Device Type</th><th>Total</th><th>Active</th><th>Inactive</th><th>Comm. %</th></tr></thead>
            <tbody>
              {deviceTypeRows.map((d, i) => {
                const pctVal = commPct(d.active, d.inactive);
                const isAll = d.type === ALL_METERS_LABEL; // summary row
                return (
                  <tr key={i} style={{
                    ...(typesLoading ? { opacity: 0.6 } : {}),
                    ...(isAll ? { background: 'var(--bg3, #f1f5f9)', borderTop: '2px solid var(--border)' } : {}),
                  }}>
                    <td style={{ color: 'var(--text)', fontWeight: 500 }}>{d.type}</td>
                    <td><b>{fmtCount(d.total)}</b></td>
                    <td style={{ color: 'var(--success)' }}>{fmtCount(d.active)}</td>
                    <td style={{ color: 'var(--danger)' }}>{fmtCount(d.inactive)}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ flex: 1, height: 5, background: '#f1f5f9', borderRadius: 3, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${pctVal == null ? 0 : pctVal.toFixed(1)}%`, background: 'var(--success)', borderRadius: 3 }}></div>
                        </div>
                        <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text2)', minWidth: 30 }}>{pctVal == null ? '—' : `${pctVal.toFixed(1)}%`}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {listSel && (
        <DeviceListModal
          title={`${listSel.chartTitle} devices`}
          subtitle={`${selectedPeriod} · ${selectedMeterType === 'All' ? 'All meter types' : selectedMeterType}`}
          request={buildDeviceListRequest(listSel.prefix, listSel.status, selectedPeriod, selectedMeterType)}
          onClose={() => setListSel(null)}
        />
      )}
    </div>
  );
}