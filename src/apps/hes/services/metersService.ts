// ─── Meters section: Consumer Info / Utility Info (getOdrDeviceList) ──────────
import { ownerCode } from './meterDataService';

export type MeterLevel = 'All' | 'METER';

export interface MeterInfoQuery {
  levelName: MeterLevel;
  meterNo: string;
}

export interface MeterInfoSection {
  /** Route segment: /hes/meters/<id> */
  id: string;
  title: string;
  desc: string;
  icon: string;
  /** Sent as `consumerNo` – "N" = consumer info, "AN" = utility info. */
  consumerNo: 'N' | 'AN';
}

export const METER_INFO_URL = 'https://hesapi.mizopower.com:6011/api/v1/devices/getOdrDeviceList';

export const METER_INFO_SECTIONS: MeterInfoSection[] = [
  {
    id: 'consumer-info',
    title: 'Consumer Info',
    desc: 'Meters with their consumer details',
    icon: 'ti-user',
    consumerNo: 'N',
  },
  {
    id: 'utility-info',
    title: 'Utility Info',
    desc: 'Meters with their utility / network details',
    icon: 'ti-building-factory-2',
    consumerNo: 'AN',
  },
];

export function buildMeterInfoPayload(section: MeterInfoSection, q: MeterInfoQuery) {
  const meter = q.meterNo.trim();
  if (q.levelName === 'METER' && !meter) throw new Error('Enter a meter number.');
  return {
    levelName: q.levelName,
    // All → owner / tenant code (e.g. "MZR"), METER → the meter number typed by the user.
    levelValue: q.levelName === 'METER' ? meter : ownerCode(),
    consumerNo: section.consumerNo,
  };
}
