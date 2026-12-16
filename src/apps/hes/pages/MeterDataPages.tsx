
import React, { useEffect, useMemo, useState } from 'react';

import MeterDataTable, {
  exportCsv,
  viewRows,
  type TableSort,
} from '../components/MeterDataTable';

import {
  METER_SECTIONS,
  type DevTypeChoice,
  type LevelName,
  type MeterQuery,
} from '../services/meterDataService';

import { fetchMeterDataProgressive } from '../services/meterDataStream';

import type { HesDeviceListTable } from '../types/hesDashboard.types';

// ─── Common Styles ──────────────────────────────────────────────────────────

const ctl: React.CSSProperties = {
  padding: '7px 10px',
  border: '1px solid var(--border)',
  borderRadius: 6,
  fontSize: 12,
  outline: 'none',
};

const today = () => {
  const d = new Date();

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ─── Spinner ────────────────────────────────────────────────────────────────

function Spinner({
  size,
  color = 'currentColor',
}: {
  size: number;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 50 50"
      aria-hidden="true"
      style={{
        verticalAlign: 'middle',
        flexShrink: 0,
      }}
    >
      <circle
        cx="25"
        cy="25"
        r="20"
        fill="none"
        stroke={color}
        strokeOpacity="0.2"
        strokeWidth="6"
      />

      <path
        d="M25 5a20 20 0 0 1 20 20"
        fill="none"
        stroke={color}
        strokeWidth="6"
        strokeLinecap="round"
      >
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 25 25"
          to="360 25 25"
          dur="0.8s"
          repeatCount="indefinite"
        />
      </path>
    </svg>
  );
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function MeterDataPage({
  sectionId,
}: {
  sectionId: string;
}) {
  // ─── Current Section ──────────────────────────────────────────────────────

  const section =
    METER_SECTIONS.find((s) => s.id === sectionId) ??
    METER_SECTIONS[0];

  // ─── Dynamic Filter Configuration ─────────────────────────────────────────

  // Date filters are hidden for APIs that do not use date parameters.
  const showDateFilter = section.supportsDateFilter !== false;

  // Device type is hidden when the API does not use devType.
  const showDeviceType = section.supportsDevType !== false;

  // CT/PT is available only if an MF endpoint is configured.
  const showCTPT =
    section.supportsCTPT !== false &&
    Boolean(section.mfEndpoint);

  // ─── Form State ───────────────────────────────────────────────────────────

  const [form, setForm] = useState<MeterQuery>(() => ({
    devType: '1P',
    levelName: 'All',
    meterNo: '',
    from: `${today()}T00:00`,
    to: `${today()}T23:59`,
  }));

  const [query, setQuery] = useState<MeterQuery | null>(null);

  // Used to force a new request when Retry is clicked.
  const [requestVersion, setRequestVersion] = useState(0);

  // ─── Result State ─────────────────────────────────────────────────────────

  const [result, setResult] = useState<{
    loading: boolean;
    error: string;
    table: HesDeviceListTable | null;
    megabytes?: number;
  }>({
    loading: false,
    error: '',
    table: null,
  });

  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<TableSort>(null);

  // ─── Reset When Section Changes ───────────────────────────────────────────

  useEffect(() => {
    const currentDate = today();

    setForm({
      devType: '1P',
      levelName: 'All',
      meterNo: '',
      from: `${currentDate}T00:00`,
      to: `${currentDate}T23:59`,
    });

    setQuery(null);
    setSearch('');
    setSort(null);
    setRequestVersion(0);

    setResult({
      loading: false,
      error: '',
      table: null,
    });
  }, [sectionId]);

  // ─── Fetch Data ──────────────────────────────────────────────────────────

  useEffect(() => {
    if (!query) return;

    const controller = new AbortController();

    setResult({
      loading: true,
      error: '',
      table: null,
    });

    fetchMeterDataProgressive(
      section,
      query,
      controller.signal,
      ({ table, megabytes }) => {
        if (!controller.signal.aborted) {
          setResult({
            loading: true,
            error: '',
            table,
            megabytes,
          });
        }
      },
    )
      .then((table) => {
        if (!controller.signal.aborted) {
          setResult({
            loading: false,
            error: '',
            table,
          });
        }
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) {
          setResult({
            loading: false,
            error: err.message || 'Unable to load meter data.',
            table: null,
          });
        }
      });

    return () => controller.abort();

  }, [query, section, requestVersion]);

  // ─── Validation ───────────────────────────────────────────────────────────

  const invalid =
    (
      showDateFilter &&
      (!form.from || !form.to)
    )
      ? 'Choose both dates.'

      : (
        showDateFilter &&
        form.from > form.to
      )
        ? 'The start date must be before the end date.'

        : form.levelName === 'METER' && !form.meterNo.trim()
          ? 'Enter a meter number.'

          : '';

  // ─── Form Handlers ────────────────────────────────────────────────────────

  const choose = (patch: Partial<MeterQuery>) => {
    setForm((current) => ({
      ...current,
      ...patch,
    }));
  };

  const submit = () => {
    if (invalid) return;

    // Use only the filters supported by the current section.
    const request: MeterQuery = {
      ...form,

      devType: showDeviceType
        ? (form.devType === 'CTPT' && !showCTPT ? '1P' : form.devType)
        : '1P',

      from: showDateFilter ? form.from : '',
      to: showDateFilter ? form.to : '',

      meterNo:
        form.levelName === 'METER'
          ? form.meterNo.trim()
          : '',
    };

    setQuery(request);
  };

  // ─── Retry ────────────────────────────────────────────────────────────────

  const retry = () => {
    if (!query) return;

    setRequestVersion((version) => version + 1);
  };

  // ─── Export ───────────────────────────────────────────────────────────────

  const handleExport = () => {
    if (!table || !rows.length) return;

    const dateSuffix = query?.from
      ? query.from.slice(0, 10)
      : today();

    exportCsv(
      table.columns,
      rows,
      `${section.id}_${query?.devType ?? 'all'}_${dateSuffix}`,
    );
  };

  // ─── Table Data ───────────────────────────────────────────────────────────

  const {
    loading,
    error,
    table,
    megabytes,
  } = result;

  const rows = useMemo(
    () =>
      table
        ? viewRows(
            table.columns,
            table.rows,
            search,
            sort,
          )
        : [],
    [table, search, sort],
  );

  // ─── UI ───────────────────────────────────────────────────────────────────

  return (
    <div>
      <div className="card">

        {/* ─── Header and Filters ─────────────────────────────────────── */}

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            marginBottom: 12,
          }}
        >

          {/* Section Title */}

          <h2
            style={{
              margin: 0,
              marginRight: 8,
              fontSize: 15,
            }}
          >
            {section.title}
          </h2>

          {/* Table Search */}

          <input
            type="search"
            aria-label="Search table"
            placeholder="Search..."
            style={{
              ...ctl,
              width: 140,
            }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          {/* Date Filters */}

          {showDateFilter && (
            <>
              <input
                aria-label="Start date"
                type="datetime-local"
                style={{
                  ...ctl,
                  width: 185,
                }}
                value={form.from}
                onChange={(e) =>
                  choose({
                    from: e.target.value,
                  })
                }
              />

              <input
                aria-label="End date"
                type="datetime-local"
                style={{
                  ...ctl,
                  width: 185,
                }}
                value={form.to}
                onChange={(e) =>
                  choose({
                    to: e.target.value,
                  })
                }
              />
            </>
          )}

          {/* Device Type */}

          {showDeviceType && (
            <select
              aria-label="Device type"
              style={ctl}
              value={form.devType}
              onChange={(e) =>
                choose({
                  devType: e.target.value as DevTypeChoice,
                })
              }
            >
              <option value="1P">1P</option>
              <option value="3P">3P</option>

              {showCTPT && (
                <option value="CTPT">CT/PT</option>
              )}
            </select>
          )}

          {/* Level Filter */}

          <select
            aria-label="Level"
            style={ctl}
            value={form.levelName}
            onChange={(e) =>
              choose({
                levelName: e.target.value as LevelName,
                meterNo: '',
              })
            }
          >
            <option value="All">All</option>
            <option value="METER">Meter</option>
          </select>

          {/* Meter Number */}

          {form.levelName === 'METER' && (
            <input
              aria-label="Meter number"
              style={{
                ...ctl,
                width: 140,
              }}
              placeholder="Meter number"
              value={form.meterNo}
              onChange={(e) =>
                choose({
                  meterNo: e.target.value,
                })
              }
            />
          )}

          {/* Fetch Button */}

          <button
            className="btn-sm btn-primary"
            disabled={!!invalid || loading}
            onClick={submit}
          >
            {loading ? (
              <Spinner size={12} />
            ) : (
              <i className="ti ti-search" />
            )}

            {' '}

            {loading ? 'Fetching...' : 'Fetch'}
          </button>

          {/* Export Button */}

          <button
            className="btn-sm"
            disabled={loading || !rows.length}
            style={{
              background: '#16a34a',
              borderColor: '#16a34a',
              color: '#fff',
              opacity: !loading && rows.length ? 1 : 0.5,
            }}
            onClick={handleExport}
          >
            <i className="ti ti-file-export" />
            {' '}Export
          </button>

        </div>

        {/* ─── Validation ─────────────────────────────────────────────── */}

        {invalid && (
          <p
            role="status"
            style={{
              fontSize: 12,
              color: 'var(--text2)',
            }}
          >
            {invalid}
          </p>
        )}

        {/* ─── Initial Loading ───────────────────────────────────────── */}

        {loading && !table && (
          <div
            role="status"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              minHeight: 240,
              fontSize: 12,
              color: 'var(--text2)',
            }}
          >
            <Spinner
              size={44}
              color="var(--accent)"
            />

            <span>
              Loading {section.title}...
            </span>
          </div>
        )}

        {/* ─── Progressive Loading ────────────────────────────────────── */}

        {loading && table && (
          <div
            role="status"
            style={{
              marginBottom: 10,
              padding: '8px 12px',
              border: '1px solid var(--border)',
              borderRadius: 8,
              fontSize: 12,
              color: 'var(--text2)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Spinner
                size={16}
                color="var(--accent)"
              />

              <span>
                Loading more...{' '}
                <b>
                  {table.rows.length.toLocaleString()}
                </b>{' '}
                rows received (
                {(megabytes ?? 0).toFixed(1)} MB).
                Export is available when loading finishes.
              </span>
            </div>

            <progress
              aria-label="Loading rows"
              style={{
                width: '100%',
                height: 4,
                marginTop: 6,
                display: 'block',
              }}
            />
          </div>
        )}

        {/* ─── Error and Retry ───────────────────────────────────────── */}

        {error && (
          <p
            role="alert"
            style={{
              fontSize: 12,
              color: 'var(--danger)',
            }}
          >
            {error}

            {' '}

            <button
              className="btn-sm"
              onClick={retry}
              disabled={loading}
            >
              <i className="ti ti-refresh" />
              {' '}Retry
            </button>
          </p>
        )}

        {/* ─── Data Table ─────────────────────────────────────────────── */}

        {table && (
          loading || table.rows.length ? (
            <MeterDataTable
              columns={table.columns}
              rows={rows}
              total={table.rows.length}
              sort={sort}
              onSort={setSort}
              resetKey={`${search}|${sort?.col}|${sort?.dir}`}
            />
          ) : (
            <p
              role="status"
              style={{
                fontSize: 12,
                color: 'var(--text2)',
              }}
            >
              No data for this selection.
              Try another date range or meter type.
            </p>
          )
        )}

      </div>
    </div>
  );
}
