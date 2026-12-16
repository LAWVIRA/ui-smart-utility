// ─── Meter map: dashboardDetails API data + IndexedDB cache ───────────────────
// The API is called once per page load / login. After that the map and all of
// its filters work only from the cached rows.
import { TokenStore } from '../../../shared/utils/api';
import { fetchDashboardDetails } from './hesDashboardService';

export interface MapMeter {
  device: string;
  type: string;
  lat: number | null;
  lng: number | null;
  status: string;
  consumer: string;
  subdivision: string;
  feeder: string;
  substation: string;
  dt: string;
  nicIp: string;
  crn: string;
}

const DB_NAME = 'hesMeterMap';
const STORE = 'meters';

// ── Parsing ──────────────────────────────────────────────────────────────────
/** "", "na", "NA" mean "no value". */
const text = (v: unknown): string => {
  const s = v == null ? '' : String(v).trim();
  return s.toLowerCase() === 'na' ? '' : s;
};

function normalizeType(raw: string): string {
  const s = raw.toLowerCase();
  if (/single|1\s*ph/.test(s)) return 'Single Phase';
  if (/three|3\s*ph/.test(s)) return 'Three Phase';
  if (/\bht/.test(s)) return 'HT Meter';
  if (/\bct/.test(s)) return 'CT Meter';
  return raw;
}

export function toCoords(a: unknown, b: unknown): [number | null, number | null] {
  let lat = parseFloat(String(a));
  let lng = parseFloat(String(b));
  // Some records have latitude / longitude swapped (e.g. latitude 92.18).
  if (Math.abs(lat) > 90 && Math.abs(lng) <= 90) [lat, lng] = [lng, lat];
  const valid = Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  return valid ? [lat, lng] : [null, null];
}

/** The API sends one array per column; turn them into one object per meter. */
function toMeters(data: Record<string, unknown>): MapMeter[] {
  const col = (name: string): unknown[] => (Array.isArray(data[name]) ? (data[name] as unknown[]) : []);
  const lats = col('LATITUDE');
  const lngs = col('LONGITUDE');
  const meterTypes = col('METERTYPE');
  const deviceTypes = col('DEVICE_TYPE');
  return col('DEVICE').map((device, i) => {
    const [lat, lng] = toCoords(lats[i], lngs[i]);
    const at = (name: string) => text(col(name)[i]);
    return {
      device: text(device),
      type: normalizeType(text(meterTypes[i]) || text(deviceTypes[i])),
      lat,
      lng,
      status: at('STATUS'),
      consumer: at('CONSUMER_NAME'),
      subdivision: at('SUBDIVISION'),
      feeder: at('FEEDER'),
      substation: at('SUBSTATION'),
      dt: at('DT'),
      nicIp: at('NICIP'),
      crn: at('CRN'),
    };
  });
}

// ── IndexedDB ────────────────────────────────────────────────────────────────
function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DB_NAME, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = () => resolve(undefined);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(STORE, mode);
        const req = action(tx.objectStore(STORE));
        tx.oncomplete = () => { db.close(); resolve(req.result); };
        tx.onabort = () => { db.close(); resolve(undefined); };
      };
    } catch {
      resolve(undefined); // IndexedDB unavailable → the API is simply called again
    }
  });
}

// ── Cache lifecycle ──────────────────────────────────────────────────────────
let booted: Promise<unknown> | null = null;
let generation = 0;
const inflight = new Map<string, Promise<MapMeter[]>>();

/** Empties the cache. Can also be called directly from the logout handler. */
export function clearMeterMapCache(): Promise<unknown> {
  generation += 1;
  inflight.clear();
  return run('readwrite', (s) => s.clear());
}

/** Signed-in user (JWT `sub`), so one user never sees another user's cache. */
function sessionUser(): string {
  try {
    const part = TokenStore.getAccess()!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return String(JSON.parse(atob(part)).sub ?? '');
  } catch {
    return '';
  }
}

/** First use after a page load clears old data and starts watching for logout. */
function boot(): Promise<unknown> {
  if (!booted) {
    booted = clearMeterMapCache();
    let signedIn = !!TokenStore.getAccess();
    window.setInterval(() => {
      const now = !!TokenStore.getAccess();
      if (signedIn && !now) void clearMeterMapCache();
      signedIn = now;
    }, 1000);
  }
  return booted;
}

export async function loadMeterMap(levelValue: string): Promise<MapMeter[]> {
  await boot();
  const user = sessionUser();
  const key = `${user}|${levelValue}`;
  const cached = await run<MapMeter[]>('readonly', (s) => s.get(key));
  if (cached) return cached;

  let request = inflight.get(key);
  if (!request) {
    const startedIn = generation;
    request = fetchDashboardDetails({ levelName: 'All', levelValue })
      .then(async (data) => {
        const meters = toMeters(data);
        if (startedIn === generation) await run('readwrite', (s) => s.put(meters, key));
        return meters;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, request);
  }
  return request;
}
