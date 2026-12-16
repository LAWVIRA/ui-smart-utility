import React, { useEffect, useRef } from 'react';

/**
 * Small map with one pin. Uses the same global Leaflet (`window.L`) as the
 * dashboard map, so no new dependency is needed.
 */
export default function MeterLocationMap({
  lat, lng, label, height = 170,
}: { lat: number | null; lng: number | null; label: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const L = (window as any).L;
  const hasPoint = lat != null && lng != null;

  useEffect(() => {
    if (!hasPoint || !L || !ref.current) return;
    const map = L.map(ref.current, { center: [lat, lng], zoom: 15, scrollWheelZoom: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    // Circle marker: no marker image files needed.
    L.circleMarker([lat, lng], { radius: 9, color: '#fff', weight: 2, fillColor: '#2563eb', fillOpacity: 1 })
      .addTo(map)
      .bindPopup(`<b>${label.replace(/[<>&"]/g, '')}</b>`);
    const t = setTimeout(() => map.invalidateSize(), 250);
    return () => { clearTimeout(t); map.remove(); };
  }, [lat, lng, label, hasPoint, L]);

  if (!hasPoint) {
    return (
      <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: 'var(--text3)', fontSize: 12, border: '1px dashed var(--border)', borderRadius: 8, padding: 12 }}>
        <div><i className="ti ti-map-off" style={{ fontSize: 22, display: 'block', marginBottom: 4 }} />Location not available for this meter.</div>
      </div>
    );
  }

  const osm = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
  return (
    <div>
      {L ? (
        <div ref={ref} style={{ height, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)' }} />
      ) : (
        <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)', fontSize: 12, border: '1px dashed var(--border)', borderRadius: 8 }}>
          Map library is not loaded.
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11, color: 'var(--text3)', marginTop: 6 }}>
        <span>{lat!.toFixed(5)}, {lng!.toFixed(5)}</span>
        <a href={osm} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>Open larger map ↗</a>
      </div>
    </div>
  );
}