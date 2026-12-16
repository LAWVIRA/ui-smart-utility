import React, { useEffect, useMemo, useState } from 'react';
import { fmtDT } from '../../../shared/utils/mockData';
import OdrFirmwarePanel from '../components/OdrFirmwarePanel';
import { loadDevices, sendCommand, type OdrDevice } from '../services/odrService';

type Cmd = { value: string; label: string; options?: string[]; input?: string };
const list = (s: string): Cmd[] => s.split(',').map((p) => { const [value, label = value] = p.split(':'); return { value, label }; });

const IPS = ['[2400:5300:1::211]:4058', '[2400:5300:1::211]:4057', '[2400:5300:1::211]:4056'];
const SEC = ['900 sec', '1800 sec'];
const COMMANDS: Record<string, Cmd[]> = {
  profile: list('InstantRead:Instant Read,NamePlate:Nameplate,BillingData:Billing,PowerEvents:Power Events,VoltageEvents:Voltage Events,CurrentEvents:Current Events,OtherEvents:Other Events,TransactionEvents:Transaction Events,ControlEvents:Control Events,NonRollOverEvent:Non Roll Over Event,DailyLP:Daily LP,DeltaLP:Delta LP'),
  'config-read': list('ActivitySchedulePush:Activity Schedule Push,AlertIPPush:Alert IP Push,Connect:Relay Status,CurrentBalanceAmount:Current Balance Amount,CurrentBalanceTime:Current Balance Time,DemandIntegrationPeriod:Demand Integration Period,MeteringMode:Metering Mode,InstantIPPush:Instant IP Push,RTCClock:RTC Clock,PaymentMode:Payment Mode,LastTokenRechargeTime:Last Token Recharge Time,ProfileCapturePeriod:Profile Capture Period,LoadLimit:Load Limit,LastTokenRechargeAmount:Last Token Recharge Amount,TotalAmountAtLastRecharge:Total Amount At Last Recharge,ActivityCalendar:TOD'),
  'config-write': [
    { value: 'RTCClock', label: 'RTC Sync' },
    { value: 'DemandIntegrationPeriod', label: 'Demand Integration Period', options: SEC },
    { value: 'ProfileCapturePeriod', label: 'Profile Capture Period', options: SEC },
    { value: 'LoadLimit', label: 'Load Limit', input: 'number' },
    { value: 'MeteringMode', label: 'Metering Mode', options: ['Import Only', 'Import/Export'] },
    { value: 'LoadControlMode', label: 'Load Control Mode', options: ['mode0', 'mode1', 'mode2', 'mode3', 'mode4', 'mode5', 'mode6'] },
    { value: 'InstantIPPush', label: 'Instant Push IP', options: IPS },
    { value: 'AlertIPPush', label: 'Alert Push IP', options: IPS },
    { value: 'PushSetupDuration', label: 'Push Setup Duration', input: 'datetime-local' },
    { value: 'BillingDates', label: 'Billing Date', input: 'datetime-local' },
    { value: 'MdReset', label: 'MD Reset' },
    { value: 'ActivityCalendar', label: 'TOD (Date)', input: 'datetime-local' },
    { value: 'PaymentMode', label: 'Payment Mode', options: ['Prepaid', 'Postpaid'] },
  ],
  ping: list('Ping'),
  'load-control': list('Connect,Disconnect'),
  firmware: [],
};
const NO_VALUE = ['RTCClock', 'MdReset'];
const TYPES = [
  { id: 'profile', label: 'Profile Read', icon: 'ti-chart-line' },
  { id: 'config-read', label: 'Config Read', icon: 'ti-eye' },
  { id: 'config-write', label: 'Config Write', icon: 'ti-edit', write: true },
  { id: 'ping', label: 'Ping', icon: 'ti-radar' },
  { id: 'load-control', label: 'Load Control', icon: 'ti-toggle-right', write: true },
  { id: 'firmware', label: 'Firmware', icon: 'ti-cloud-upload', write: true },
];
const PAGE = 15;
const ctl: React.CSSProperties = { padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none' };

/** Same value formats as the previous Angular page. */
function writeValue(cmd: string, v: string): string {
  const [date = '', time = ''] = v.split('T');
  const [hh = '', mm = '', ss = '00'] = time.split(':');
  switch (cmd) {
    case 'RTCClock': case 'MdReset': return '';
    case 'BillingDates': return `${date.split('-')[2]}:${hh}:${mm}:${ss}`;
    case 'ActivityCalendar': return `00:00:00,06:00:00,12:00:00,18:00:00|${date} ${hh}:${Number(mm) < 30 ? '00' : '30'}:00`;
    case 'PaymentMode': return v === 'Postpaid' ? '0' : '1';
    case 'MeteringMode': return v === 'Import Only' ? '0' : '1';
    case 'DemandIntegrationPeriod': case 'ProfileCapturePeriod': return v === '900 sec' ? '900' : '1800';
    case 'LoadControlMode': return v.replace('mode', '');
    default: return v;
  }
}

const today = () => new Date().toLocaleDateString('en-CA'); // yyyy-MM-dd, local

export default function OnDemandPage() {
  const [odrType, setOdrType] = useState('profile');
  const [selectedCommands, setSelectedCommands] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [range, setRange] = useState({ from: `${today()}T00:00`, to: `${today()}T23:59` });
  const [devices, setDevices] = useState<OdrDevice[]>([]);
  const [selectedMeters, setSelectedMeters] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ type: '', manufacturer: '', group: '' });
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ success: boolean; msg: string } | null>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const canWrite = localStorage.getItem('WriteAccess') !== '0';

  const notify = (success: boolean, msg: string) => setResult({ success, msg });
  const load = (refresh = false) => {
    setLoading(true); setSelectedMeters([]);
    loadDevices(refresh).then(setDevices).catch((e) => notify(false, e.message)).finally(() => setLoading(false));
  };
  useEffect(() => load(), []); // eslint-disable-line

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) =>
      (!q || Object.values(d).some((v) => v.toLowerCase().includes(q))) &&
      (Object.keys(filters) as (keyof typeof filters)[]).every((k) => !filters[k] || d[k] === filters[k]));
  }, [devices, search, filters]);
  useEffect(() => setPage(0), [search, filters]);

  // Only meters that are selected AND visible under the filters receive commands.
  const chosen = useMemo(() => {
    const set = new Set(selectedMeters);
    return filtered.filter((d) => set.has(d.meterNo)).map((d) => d.meterNo);
  }, [filtered, selectedMeters]);
  const chosenSet = new Set(chosen);
  const allChosen = filtered.length > 0 && chosen.length === filtered.length;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));

  const commands = COMMANDS[odrType];
  const needsDates = odrType === 'profile' && selectedCommands.some((c) => c === 'DailyLP' || c === 'DeltaLP');
  const missingValue = odrType === 'config-write' && selectedCommands.some((c) => !NO_VALUE.includes(c) && !values[c]);
  const single = odrType === 'load-control';
  const disabled = running || !selectedCommands.length || !chosen.length || missingValue ||
    (single && chosen.length !== 1) || (needsDates && (!range.from || !range.to || range.from > range.to));

  const reset = () => { setSelectedCommands([]); setValues({}); setSelectedMeters([]); };
  const toggleCommand = (cmd: string) =>
    setSelectedCommands((p) => (p.includes(cmd) ? p.filter((c) => c !== cmd) : single ? [cmd] : [...p, cmd]));
  const toggleMeter = (id: string) => setSelectedMeters((p) => (p.includes(id) ? p.filter((i) => i !== id) : [...p, id]));

  const submit = async () => {
    const targets = chosen.map((device) => ({ device }));
    const fmt = (v: string) => `${v.replace('T', ' ')}${v.length === 16 ? ':00' : ''}`;
    const [path, payload]: [string, unknown] =
      odrType === 'profile' ? ['/cmd/multi/async', { commandName: selectedCommands, devices: targets, ...(needsDates ? { startDate: fmt(range.from), endDate: fmt(range.to) } : {}) }]
      : odrType === 'config-read' ? ['/cfg/multi/read/async', { commandName: selectedCommands, devices: targets }]
      : odrType === 'ping' ? ['/cmd/multi/ping/async', { devices: targets }]
      : odrType === 'config-write' ? ['/cfg/multi/config/async', { commands: selectedCommands, commandsVal: selectedCommands.map((c) => writeValue(c, values[c] ?? '')), devices: targets }]
      : ['/cfg/multi/config/async', { commands: selectedCommands, commandsVal: [], devices: targets }];
    const log = { time: new Date().toISOString(), type: odrType, cmd: selectedCommands.join(', '), meters: targets.length };
    const started = Date.now();
    const finish = (status: string) => setLogs((p) => [{ ...log, status, duration: `${((Date.now() - started) / 1000).toFixed(1)}s` }, ...p]);
    setRunning(true); setResult(null);
    try {
      await sendCommand(path, payload);
      notify(true, `Command sent to ${targets.length} meter(s).`);
      finish('SUCCESS'); reset();
    } catch (e: any) {
      notify(false, `Command failed. ${e.message}`);
      finish('FAILED');
    } finally { setRunning(false); }
  };

  const options = (key: 'type' | 'manufacturer' | 'group', all: string) => (
    <select aria-label={all} style={ctl} value={filters[key]} onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.value }))}>
      <option value="">{all}</option>
      {[...new Set(devices.map((d) => d[key]).filter(Boolean))].sort().map((v) => <option key={v}>{v}</option>)}
    </select>
  );

  return (
    <div>
      {/* <div className="page-header">
        <h2>On-Demand Commands (ODR)</h2>
        <p>Send real-time commands to meters — Profile Read, Config, Ping, Load Control & Firmware</p>
      </div> */}

      <div className="odr-card">
        <div className="odr-header">
          <i className="ti ti-send"></i> ON-DEMAND COMMAND
          <button title="Refresh meter list" aria-label="Refresh meter list" onClick={() => load(true)} disabled={loading}
            style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 16 }}>
            <i className="ti ti-refresh"></i>
          </button>
        </div>
        <div className="odr-body">
          <div className="odr-radio-row">
            {TYPES.filter((t) => canWrite || !t.write).map((t) => (
              <label key={t.id} className="odr-radio">
                <input type="radio" name="odr-type" checked={odrType === t.id}
                  onChange={() => { setOdrType(t.id); reset(); setResult(null); }} />
                <i className={`ti ${t.icon}`} style={{ fontSize: 13 }}></i> {t.label}
              </label>
            ))}
          </div>

          {odrType === 'firmware' ? <OdrFirmwarePanel meters={chosen} notify={notify} /> : (
            <div style={{ background: '#f7f8fa', border: '1px solid var(--border)', borderRadius: 8, padding: '.75rem', marginBottom: '1rem' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text2)', marginBottom: '.5rem', textTransform: 'uppercase', letterSpacing: '.4px' }}>
                Commands <span style={{ color: 'var(--text3)', fontWeight: 400 }}>({selectedCommands.length} selected)</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {commands.map((cmd) => {
                  const on = selectedCommands.includes(cmd.value);
                  const set = (v: string) => setValues((p) => ({ ...p, [cmd.value]: v }));
                  return (
                    <span key={cmd.value} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '4px 10px', background: on ? '#eff6ff' : '#fff', border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 20, color: on ? 'var(--accent)' : 'var(--text2)' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                        <input type="checkbox" checked={on} onChange={() => toggleCommand(cmd.value)} style={{ accentColor: 'var(--accent)' }} />
                        {cmd.label}
                      </label>
                      {on && odrType === 'config-write' && cmd.options && (
                        <select aria-label={cmd.label} value={values[cmd.value] ?? ''} onChange={(e) => set(e.target.value)}>
                          <option value="">Select</option>
                          {cmd.options.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      )}
                      {on && odrType === 'config-write' && cmd.input && (
                        <input aria-label={cmd.label} type={cmd.input} step="1" value={values[cmd.value] ?? ''} onChange={(e) => set(e.target.value)} />
                      )}
                    </span>
                  );
                })}
              </div>
              {!single && odrType !== 'ping' && (
                <button className="btn-sm" style={{ marginTop: '.5rem', fontSize: 10 }}
                  onClick={() => setSelectedCommands(selectedCommands.length === commands.length ? [] : commands.map((c) => c.value))}>
                  {selectedCommands.length === commands.length ? 'Deselect All' : 'Select All'}
                </button>
              )}
              {needsDates && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8, alignItems: 'center', fontSize: 12 }}>
                  From <input type="datetime-local" step="1" style={ctl} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
                  To <input type="datetime-local" step="1" style={ctl} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
                </div>
              )}
              {single && chosen.length > 1 && <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 8 }}>Please select only one device for Load Control.</div>}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, marginBottom: '.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input placeholder="Consumer / Meter No." className="search-input" style={{ flex: 1 }} value={search} onChange={(e) => setSearch(e.target.value)} />
            {options('type', 'All Types')}
            {options('manufacturer', 'All Manufacturers')}
            {options('group', 'All Groups')}
            <span style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 500 }}>{chosen.length} selected</span>
            {odrType !== 'firmware' && (
              <button className="btn-sm btn-primary" onClick={submit} disabled={disabled}>
                <i className="ti ti-send"></i> {running ? 'Sending…' : 'Submit'}
              </button>
            )}
          </div>

          {running && <progress aria-label="Sending command" style={{ width: '100%', height: 4 }} />}
          {result && (
            <div role="status" className={`odr-result-bar show ${result.success ? '' : 'error'}`}>
              <i className={`ti ${result.success ? 'ti-circle-check' : 'ti-circle-x'}`}></i>
              {result.msg}
            </div>
          )}

          <div style={{ overflowX: 'auto' }}>
            <table className="odr-table">
              <thead>
                <tr>
                  <th><input type="checkbox" aria-label="Select all filtered meters" checked={allChosen} onChange={() => setSelectedMeters(allChosen ? [] : filtered.map((d) => d.meterNo))} /></th>
                  <th>Consumer No.</th><th>Meter No.</th><th>Type</th><th>Manufacturer</th><th>Group</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(page * PAGE, (page + 1) * PAGE).map((d) => (
                  <tr key={d.meterNo}>
                    <td><input type="checkbox" aria-label={`Select ${d.meterNo}`} checked={chosenSet.has(d.meterNo)} onChange={() => toggleMeter(d.meterNo)} /></td>
                    <td>{d.consumerNo}</td>
                    <td style={{ color: 'var(--accent)', fontWeight: 500 }}>{d.meterNo}</td>
                    <td>{d.type}</td>
                    <td>{d.manufacturer}</td>
                    <td>{d.group}</td>
                  </tr>
                ))}
                {!filtered.length && <tr><td colSpan={6}>{loading ? 'Loading meters…' : 'No meters found.'}</td></tr>}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 12 }}>
            <span style={{ marginRight: 'auto', color: 'var(--text3)' }}>{filtered.length.toLocaleString()} meters</span>
            <button className="btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {pages}</span>
            <button className="btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      </div>

      <div className="odr-card">
        <div className="odr-header" style={{ background: '#0f172a' }}><i className="ti ti-list-details"></i> Command Execution Log</div>
        <div className="odr-body">
          {logs.length === 0 ? (
            <div style={{ color: 'var(--text3)', fontSize: 12, textAlign: 'center', padding: '1.5rem' }}>
              No commands executed yet. Submit an on-demand request above.
            </div>
          ) : (
            <table className="data-table">
              <thead><tr><th>Time</th><th>Type</th><th>Command</th><th>Meters</th><th>Status</th><th>Duration</th></tr></thead>
              <tbody>
                {logs.map((l, i) => (
                  <tr key={i}>
                    <td style={{ fontSize: 10 }}>{fmtDT(l.time)}</td>
                    <td>{l.type}</td>
                    <td>{l.cmd}</td>
                    <td>{l.meters}</td>
                    <td><span className={`pill ${l.status === 'SUCCESS' ? 'pill-green' : 'pill-red'}`}>{l.status}</span></td>
                    <td>{l.duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
