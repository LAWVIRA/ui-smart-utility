// ─── On-Demand (ODR): endpoints, requests and device cache ────────────────────
import { TokenStore } from '../../../shared/utils/api';
import { parseDeviceListTable } from './hesDashboardService';
import { ownerCode } from './meterDataService';

// ▼▼ CHECK THESE against your Angular environment.ts and device.service.ts ▼▼
const API_URL  = 'https://hesapi.mizopower.com:6011/api/v1'; // environment.apiUrl
const API_URL1 = 'https://hesapi.mizopower.com:6011/api/v1'; // environment.apiUrl1 (commands)
const DEVICE_LIST_PATH = ''; // path used by DeviceService.getDeviceList()
const deviceListBody = () => ({ levelName: 'All', levelValue: ownerCode() });
// ▲▲ ───────────────────────────────────────────────────────────────────────── ▲▲

export const owner = () => localStorage.getItem('UserID') || ownerCode();

/** Commands use Basic auth (email + basic2) like Angular, when those are stored. */
function authHeader(basic: boolean): string {
  const user = localStorage.getItem('email');
  const pass = localStorage.getItem('basic2');
  if (basic && user && pass) return 'Basic ' + btoa(`${user}:${atob(pass)}`);
  return `Bearer ${TokenStore.getAccess() ?? ''}`;
}

async function request(url: string, body: unknown, method = 'POST', basic = false): Promise<any> {
  const form = body instanceof FormData;
  const res = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json, text/plain, */*',
      Authorization: authHeader(basic),
      ...(form ? {} : { 'Content-Type': 'application/json' }),
    },
    body: form ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(res.status === 401 ? 'Session rejected. Please log in again.' : `Server error (HTTP ${res.status}).`);
  const text = await res.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch { /* plain-text success reply */ }
  if (json?.result === false || json?.message === 'Key Is Not Valid') throw new Error(json.message || 'Request failed.');
  return json;
}

export const sendCommand = (path: string, payload: unknown) => request(`${API_URL1}${path}`, payload, 'POST', true);

export const firmwareApi = {
  list: async (): Promise<any[]> => (await request(`${API_URL}/firmware/list`, { owner: owner() }))?.data ?? [],
  upload: (file: File, meta: Record<string, string>) => {
    const name = file.name.replace(/\.[^/.]+$/, '');
    const form = new FormData();
    form.append('data', JSON.stringify({ owner: owner(), fileName: name, imageIdentifier: name, ...meta }));
    form.append('firmwareFile', file);
    return request(`${API_URL}/firmware/uploadFile`, form);
  },
  update: (row: Record<string, string>) =>
    request(`${API_URL}/firmware/list`, [{ owner: owner(), ...row, fileName: row.imageIdentifier }], 'PUT'),
  remove: (fileName: string) => request(`${API_URL}/firmware/list`, [{ owner: owner(), fileName }], 'DELETE'),
};

// ── Device list, cached in IndexedDB for this browser session ────────────────
export interface OdrDevice { consumerNo: string; meterNo: string; type: string; manufacturer: string; group: string }

function idb<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open('hesOdr', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('devices');
      open.onerror = () => resolve(undefined);
      open.onsuccess = () => {
        const tx = open.result.transaction('devices', mode);
        const req = act(tx.objectStore('devices'));
        tx.oncomplete = () => { open.result.close(); resolve(req.result); };
        tx.onabort = () => { open.result.close(); resolve(undefined); };
      };
    } catch { resolve(undefined); }
  });
}

/** New tab, new login or different user → different key → stale data is dropped. */
function sessionKey(): string {
  let id = sessionStorage.getItem('ODR_SESSION_ID');
  if (!id) {
    id = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem('ODR_SESSION_ID', id);
  }
  return `${id}|${owner()}|${localStorage.getItem('email') ?? ''}`;
}

export async function loadDevices(refresh = false): Promise<OdrDevice[]> {
  const key = sessionKey();
  if (!refresh) {
    const cached = await idb<OdrDevice[]>('readonly', (s) => s.get(key));
    if (cached) return cached;
  }
  if (!DEVICE_LIST_PATH) throw new Error('Set DEVICE_LIST_PATH in services/odrService.ts to load meters.');
  const json = await request(`${API_URL}${DEVICE_LIST_PATH}`, deviceListBody());
  const devices = parseDeviceListTable(json?.data ?? []).rows.map((r) => ({
    consumerNo: r[0] ?? '', meterNo: r[1] ?? '', type: (r[2] ?? '').trim(),
    manufacturer: (r[3] ?? '').trim(), group: (r[4] ?? '').trim(),
  }));
  await idb('readwrite', (s) => s.clear());
  await idb('readwrite', (s) => s.put(devices, key));
  return devices;
}
