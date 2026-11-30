'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Gift,
  CalendarCheck2,
  Building2,
  Users,
  Wallet,
  Percent,
  RefreshCw,
  AlertCircle,
  Loader2,
  Sparkles,
  Award,
  Flame,
  CreditCard,
  BarChart3,
  Activity,
  Repeat,
  ShieldAlert,
  Search,
} from 'lucide-react';
import { DashboardShell } from '@/components/dashboard/shell';
import { PageHeader } from '@/components/dashboard/page-header';
import { cn } from '@/lib/utils';
import { authedFetch } from '@/lib/authedFetch';
import { normalise, type Booking } from '@/components/bookings/BookingDetailPopup';
import { normalizeBranchName } from '@/lib/branches';

// ── Types & Constants ──────────────────────────────────────────────────────────

type DayWindow = 7 | 15 | 30;
type BookingsChartView = 'type' | 'branch';
type MetricMode = 'revenue' | 'count';

interface RawVoucher {
  id: string;
  voucher_number?: string;
  gift_category?: string;
  status?: string;
  total_amount?: number | string;
  discount?: number | string;
  discount_requested_by?: string | null;
  currency?: string;
  created_at?: string;
  activated_at?: string;
  redeemed_at?: string;
  payment_through?: string;
  payment_provider?: string;
  branch_data?: { name?: string; branch_name?: string } | null;
  ordered_items?: Array<{ price?: number | string; total_price?: number | string; quantity?: number }> | null;
}

const TZ = 'Asia/Kuwait';
const DAY_WINDOWS: DayWindow[] = [7, 15, 30];
const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CHART_PALETTE = {
  primary: '#7C4D3B',
  emerald: '#10B981',
  violet: '#8B5CF6',
  amber: '#F59E0B',
  sky: '#0EA5E9',
  rose: '#F43F5E',
  indigo: '#6366F1',
  teal: '#14B8A6',
};

const BRANCH_COLORS = [
  '#7C4D3B',
  '#10B981',
  '#8B5CF6',
  '#0EA5E9',
  '#F59E0B',
  '#F43F5E',
  '#14B8A6',
  '#6366F1',
];

// ── Helpers ────────────────────────────────────────────────────────────────────

const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? 0));
  return Number.isFinite(n) ? n : 0;
};

const fmtKwd = (n: number, decimals = 3): string =>
  n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

const fmtCompactKwd = (n: number): string => {
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return n.toFixed(0);
};

const todayKw = (): string => new Date().toLocaleDateString('en-CA', { timeZone: TZ });

const addDays = (iso: string, delta: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

const dateKey = (raw: string | null | undefined): string => {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s) && !/[TZ+]/.test(s.slice(10))) return s.slice(0, 10);
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? s.slice(0, 10) : d.toLocaleDateString('en-CA', { timeZone: TZ });
};

const shortDayLabel = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short' });
};

const buildDateRange = (endIso: string, days: number): string[] => {
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    out.push(addDays(endIso, -i));
  }
  return out;
};

const pctDelta = (current: number, previous: number): number | null => {
  if (previous <= 0) return current > 0 ? 100 : null;
  return ((current - previous) / previous) * 100;
};

function classifyBookingType(b: Booking): 'spa' | 'voucher' | 'course' {
  const raw = (b.raw ?? {}) as Record<string, any>;
  const provider = String(b.payment_provider || b.payment_gateway || '').toLowerCase().trim();
  const method = String(b.payment_method || '').toLowerCase().trim();
  const payType = String(raw.payment_type || '').toLowerCase().trim();

  if (
    Boolean(b.course_data) ||
    Boolean(raw.course_subscription_id) ||
    provider === 'course' ||
    method === 'course'
  ) {
    return 'course';
  }
  if (
    provider === 'gift_voucher' ||
    method === 'gift_voucher' ||
    payType === 'gift_voucher' ||
    Boolean(raw.voucher_id) ||
    Boolean(raw.gift_voucher_id) ||
    Boolean(raw.redeemed_from_voucher_id)
  ) {
    return 'voucher';
  }
  return 'spa';
}

function bookingNetTotal(b: Booking): number {
  return num(b.total_amount || b.total_price || b.service_price);
}

function bookingDiscount(b: Booking): number {
  const raw = (b.raw ?? {}) as Record<string, any>;
  return num(
    b.discount ||
    raw.discount ||
    raw.pricing_details?.discount ||
    raw.pricing_details?.discount_amount ||
    0,
  );
}

function bookingDiscountRequester(b: Booking): string {
  const raw = (b.raw ?? {}) as Record<string, any>;
  const req =
    raw.discount_requested_by ||
    raw.pricing_details?.discount_requested_by ||
    raw.voucher_data?.discount_requested_by ||
    '';
  return String(req).trim() || 'Unspecified';
}

function bookingServiceNames(b: Booking): string[] {
  const raw = (b.raw ?? {}) as Record<string, any>;
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (val: unknown) => {
    const s = String(val ?? '').trim();
    if (!s) return;
    const k = s.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push(s);
  };
  const pkgName =
    raw.voucher_data?.package_name ||
    raw.service_data?.package_name ||
    (Array.isArray(raw.services) ? raw.services.find((x: any) => x?.package_name)?.package_name : null);
  if (pkgName) {
    push(pkgName);
    return out;
  }
  if (Array.isArray(raw.sessions)) {
    for (const sess of raw.sessions) {
      if (Array.isArray(sess?.services)) {
        for (const sv of sess.services) {
          push(sv?.service_data?.name || sv?.service_name || sv?.name);
        }
      }
    }
  }
  if (Array.isArray(raw.services)) {
    for (const sv of raw.services) {
      push(sv?.service_data?.name || sv?.service_name || sv?.name);
    }
  }
  if (out.length === 0) push(raw.service_data?.name || b.service_name || 'Spa Service');
  return out;
}

interface TherapistAttribution {
  id: string;
  name: string;
  revenue: number;
  sessions: number;
  branch: string;
}

function extractTherapistAttributions(b: Booking): TherapistAttribution[] {
  const raw = (b.raw ?? {}) as Record<string, any>;
  const branch = normalizeBranchName(b.branch_name || 'Other Branch') || 'Other Branch';
  const total = bookingNetTotal(b);

  // 1. Prefer authoritative completed_therapist_services ledger (exact discounted/voucher prices!)
  const ledger = raw.completed_therapist_services;
  if (Array.isArray(ledger) && ledger.length > 0) {
    const out: TherapistAttribution[] = [];
    for (const entry of ledger) {
      if (!entry || typeof entry !== 'object') continue;
      const name = String(entry.therapist_name || '').trim();
      const id = String(entry.therapist_id || name).trim();
      if (!name && !id) continue;
      out.push({
        id: id || name,
        name: name || 'Therapist',
        revenue: num(entry.total_price),
        sessions: 1,
        branch,
      });
    }
    if (out.length > 0) return out;
  }

  // 2. Fallback: unique therapists across sessions / top-level, split equally
  const map = new Map<string, string>();
  const addT = (idVal: unknown, dataVal: any, nameVal?: unknown) => {
    const idStr = String(idVal ?? dataVal?.id ?? '').trim();
    const nm = String(
      nameVal ||
      dataVal?.full_name ||
      dataVal?.name ||
      dataVal?.therapist_name ||
      [dataVal?.first_name, dataVal?.last_name].filter(Boolean).join(' ') ||
      '',
    ).trim();
    const key = (idStr || nm).toLowerCase();
    if (!key || key === 'unassigned') return;
    if (!map.has(key)) map.set(key, nm || 'Therapist');
  };

  if (Array.isArray(raw.sessions)) {
    for (const s of raw.sessions) {
      if (!s || typeof s !== 'object') continue;
      addT(s.therapist_id, s.therapist_data, s.therapist_name);
      addT(s.secondary_therapist_id, s.secondary_therapist_data, s.secondary_therapist_name);
      addT(s.tertiary_therapist_id, s.tertiary_therapist_data, s.tertiary_therapist_name);
    }
  }
  addT(b.therapist_id, raw.therapist_data, b.therapist_name);
  addT(raw.secondary_therapist_id, raw.secondary_therapist_data, raw.secondary_therapist_name);
  addT(raw.tertiary_therapist_id, raw.tertiary_therapist_data, raw.tertiary_therapist_name);

  if (map.size === 0) return [];
  const share = total / map.size;
  return Array.from(map.entries()).map(([id, name]) => ({
    id,
    name,
    revenue: share,
    sessions: 1,
    branch,
  }));
}

function voucherEffectiveDate(v: RawVoucher): string {
  return dateKey(v.activated_at || v.created_at);
}

function isVoucherPhysical(v: RawVoucher): boolean {
  const cat = String(v.gift_category || '').toLowerCase();
  if (cat === 'physical') return true;
  if (Array.isArray(v.ordered_items) && v.ordered_items.length > 0) return true;
  return false;
}

// ── Reusable Pill Switcher ─────────────────────────────────────────────────────

function WindowSwitcher({
  value,
  onChange,
}: {
  value: DayWindow;
  onChange: (w: DayWindow) => void;
}) {
  return (
    <div className="inline-flex items-center rounded-xl border border-border/70 bg-muted/40 p-0.5 text-[11px] font-semibold">
      {DAY_WINDOWS.map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => onChange(d)}
          className={cn(
            'rounded-lg px-2.5 py-1 transition cursor-pointer',
            value === d
              ? 'bg-primary text-primary-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {d}d
        </button>
      ))}
    </div>
  );
}

function DeltaBadge({ delta, suffix }: { delta: number | null; suffix: string }) {
  if (delta === null) {
    return <span className="text-[11px] text-muted-foreground">No prior period data</span>;
  }
  const positive = delta >= 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold',
        positive
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
          : 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
      )}
    >
      {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      <span>
        {positive ? '+' : ''}
        {delta.toFixed(1)}% {suffix}
      </span>
    </span>
  );
}

// ── Page Component ─────────────────────────────────────────────────────────────

export default function ReportsOverviewPage() {
  const today = todayKw();

  // Master window (controls KPIs, overall trend, branch/therapist & marketing/finance cards)
  const [globalWindow, setGlobalWindow] = useState<DayWindow>(30);
  // Independent switchers on Voucher Sales and Bookings charts (sync when global changes)
  const [voucherWindow, setVoucherWindow] = useState<DayWindow>(30);
  const [voucherMetric, setVoucherMetric] = useState<MetricMode>('revenue');
  const [bookingsWindow, setBookingsWindow] = useState<DayWindow>(30);
  const [bookingsView, setBookingsView] = useState<BookingsChartView>('type');
  const [bookingsMetric, setBookingsMetric] = useState<MetricMode>('revenue');

  const [therapistSearch, setTherapistSearch] = useState('');
  const [showAllTherapists, setShowAllTherapists] = useState(false);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [vouchers, setVouchers] = useState<RawVoucher[]>([]);
  const [branchNames, setBranchNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const handleGlobalWindowChange = (w: DayWindow) => {
    setGlobalWindow(w);
    setVoucherWindow(w);
    setBookingsWindow(w);
  };

  // Fetch 60 days of completed bookings + all non-pending/cancelled vouchers + branches once
  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const from60 = addDays(today, -59);
    try {
      const [branchRes, bookingsList, vouchersList] = await Promise.all([
        authedFetch('/api/v1/branches/?page_size=200').catch(() => null),
        (async () => {
          const all: Record<string, unknown>[] = [];
          for (let p = 1; p <= 40; p++) {
            const params = new URLSearchParams({
              page: String(p),
              page_size: '100',
              status: 'completed',
              from_date: from60,
              to_date: today,
            });
            const res = await authedFetch(`/api/v1/bookings?${params.toString()}`);
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw new Error(json?.detail ?? json?.message ?? `Failed to load bookings (${res.status})`);
            }
            const list: Record<string, unknown>[] = Array.isArray(json)
              ? json
              : (json?.data ?? json?.results ?? json?.items ?? []);
            all.push(...list);
            if (!Array.isArray(list) || list.length < 100) break;
          }
          return all.map((r) => normalise(r));
        })(),
        (async () => {
          const all: RawVoucher[] = [];
          for (let p = 1; p <= 25; p++) {
            const params = new URLSearchParams({
              page: String(p),
              page_size: '100',
              exclude_statuses: 'pending,payment_pending,created,cancelled',
            });
            const res = await authedFetch(`/booknpay/api/v1/vouchers/?${params.toString()}`);
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw new Error(json?.detail ?? json?.message ?? `Failed to load vouchers (${res.status})`);
            }
            const list: RawVoucher[] = Array.isArray(json)
              ? json
              : (json?.data ?? json?.results ?? json?.items ?? []);
            all.push(...list);
            if (!Array.isArray(list) || list.length < 100) break;
          }
          return all;
        })(),
      ]);

      if (branchRes && branchRes.ok) {
        const bJson = await branchRes.json().catch(() => ({}));
        const bList: any[] = Array.isArray(bJson) ? bJson : (bJson?.data ?? bJson?.results ?? []);
        const names = Array.from(
          new Set(
            bList
              .map((b) => normalizeBranchName(String(b.name ?? b.branch_name ?? '')))
              .filter(Boolean),
          ),
        ).sort((a, b) => a.localeCompare(b));
        setBranchNames(names);
      }

      setBookings(bookingsList);
      setVouchers(vouchersList);
      setLastUpdated(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load reports overview');
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Filter helpers by window [endIso - (days-1), endIso]
  const filterBookingsWindow = useCallback(
    (days: number, offsetDays = 0) => {
      const endIso = addDays(today, -offsetDays);
      const startIso = addDays(endIso, -(days - 1));
      return bookings.filter((b) => {
        const d = dateKey(b.appointment_start || b.created_at);
        return d >= startIso && d <= endIso;
      });
    },
    [bookings, today],
  );

  const filterVouchersWindow = useCallback(
    (days: number, offsetDays = 0) => {
      const endIso = addDays(today, -offsetDays);
      const startIso = addDays(endIso, -(days - 1));
      return vouchers.filter((v) => {
        const d = voucherEffectiveDate(v);
        return d >= startIso && d <= endIso;
      });
    },
    [vouchers, today],
  );

  const currentBookings = useMemo(() => filterBookingsWindow(globalWindow, 0), [filterBookingsWindow, globalWindow]);
  const prevBookings = useMemo(() => filterBookingsWindow(globalWindow, globalWindow), [filterBookingsWindow, globalWindow]);
  const currentVouchers = useMemo(() => filterVouchersWindow(globalWindow, 0), [filterVouchersWindow, globalWindow]);
  const prevVouchers = useMemo(() => filterVouchersWindow(globalWindow, globalWindow), [filterVouchersWindow, globalWindow]);

  // ── 1. Executive KPIs ────────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const curBookRev = currentBookings.reduce((s, b) => s + bookingNetTotal(b), 0);
    const prevBookRev = prevBookings.reduce((s, b) => s + bookingNetTotal(b), 0);
    // Avoid double-counting voucher revenue already paid at voucher sale: show combined cash inflow
    // (Direct Spa/Course bookings + New Voucher Sales) AND Completed Booking Revenue separately.
    const curDirectBookRev = currentBookings
      .filter((b) => classifyBookingType(b) !== 'voucher')
      .reduce((s, b) => s + bookingNetTotal(b), 0);
    const prevDirectBookRev = prevBookings
      .filter((b) => classifyBookingType(b) !== 'voucher')
      .reduce((s, b) => s + bookingNetTotal(b), 0);

    const curVoucherRev = currentVouchers.reduce((s, v) => s + num(v.total_amount), 0);
    const prevVoucherRev = prevVouchers.reduce((s, v) => s + num(v.total_amount), 0);

    const curCashTotal = curDirectBookRev + curVoucherRev;
    const prevCashTotal = prevDirectBookRev + prevVoucherRev;

    const curBookDisc = currentBookings.reduce((s, b) => s + bookingDiscount(b), 0);
    const curVoucherDisc = currentVouchers.reduce((s, v) => s + num(v.discount), 0);
    const totalDisc = curBookDisc + curVoucherDisc;
    const grossTotal = curCashTotal + totalDisc;
    const discRate = grossTotal > 0 ? (totalDisc / grossTotal) * 100 : 0;

    const aov = currentBookings.length > 0 ? curBookRev / currentBookings.length : 0;

    const redeemedCount = currentVouchers.filter((v) => {
      const st = String(v.status || '').toLowerCase();
      return st === 'redeemed' || st === 'fulfilled' || st === 'partially_redeemed';
    }).length;
    const redemptionRate = currentVouchers.length > 0 ? (redeemedCount / currentVouchers.length) * 100 : 0;

    return {
      curCashTotal,
      cashDelta: pctDelta(curCashTotal, prevCashTotal),
      curBookRev,
      bookDelta: pctDelta(curBookRev, prevBookRev),
      bookCount: currentBookings.length,
      aov,
      curVoucherRev,
      voucherDelta: pctDelta(curVoucherRev, prevVoucherRev),
      voucherCount: currentVouchers.length,
      redemptionRate,
      totalDisc,
      discRate,
    };
  }, [currentBookings, prevBookings, currentVouchers, prevVouchers]);

  // ── 2. Overall Sales Up & Down (Line Chart) ──────────────────────────────────
  const overallTrendData = useMemo(() => {
    const dates = buildDateRange(today, globalWindow);
    const byDate = new Map<string, { spa: number; voucher: number; total: number; orders: number }>();
    dates.forEach((d) => byDate.set(d, { spa: 0, voucher: 0, total: 0, orders: 0 }));

    for (const b of currentBookings) {
      const d = dateKey(b.appointment_start || b.created_at);
      const slot = byDate.get(d);
      if (!slot) continue;
      const amt = bookingNetTotal(b);
      slot.spa += amt;
      if (classifyBookingType(b) !== 'voucher') {
        slot.total += amt;
      }
      slot.orders += 1;
    }

    for (const v of currentVouchers) {
      const d = voucherEffectiveDate(v);
      const slot = byDate.get(d);
      if (!slot) continue;
      const amt = num(v.total_amount);
      slot.voucher += amt;
      slot.total += amt;
      slot.orders += 1;
    }

    return dates.map((iso) => {
      const s = byDate.get(iso)!;
      return {
        date: shortDayLabel(iso),
        iso,
        total: Number(s.total.toFixed(3)),
        bookings: Number(s.spa.toFixed(3)),
        vouchers: Number(s.voucher.toFixed(3)),
        orders: s.orders,
      };
    });
  }, [today, globalWindow, currentBookings, currentVouchers]);

  const avgDailySales = useMemo(() => {
    if (overallTrendData.length === 0) return 0;
    return overallTrendData.reduce((s, d) => s + d.total, 0) / overallTrendData.length;
  }, [overallTrendData]);

  // ── 3. Gift Voucher Sales Bar Chart (7d / 15d / 30d) ─────────────────────────
  const voucherBarData = useMemo(() => {
    const dates = buildDateRange(today, voucherWindow);
    const winVouchers = filterVouchersWindow(voucherWindow, 0);
    const byDate = new Map<string, { digitalRev: number; physicalRev: number; digitalCnt: number; physicalCnt: number }>();
    dates.forEach((d) => byDate.set(d, { digitalRev: 0, physicalRev: 0, digitalCnt: 0, physicalCnt: 0 }));

    for (const v of winVouchers) {
      const d = voucherEffectiveDate(v);
      const slot = byDate.get(d);
      if (!slot) continue;
      const amt = num(v.total_amount);
      if (isVoucherPhysical(v)) {
        slot.physicalRev += amt;
        slot.physicalCnt += 1;
      } else {
        slot.digitalRev += amt;
        slot.digitalCnt += 1;
      }
    }

    const series = dates.map((iso) => {
      const s = byDate.get(iso)!;
      return {
        date: shortDayLabel(iso),
        digital: voucherMetric === 'revenue' ? Number(s.digitalRev.toFixed(3)) : s.digitalCnt,
        physical: voucherMetric === 'revenue' ? Number(s.physicalRev.toFixed(3)) : s.physicalCnt,
        totalRev: s.digitalRev + s.physicalRev,
        totalCnt: s.digitalCnt + s.physicalCnt,
      };
    });

    const totalRev = winVouchers.reduce((s, v) => s + num(v.total_amount), 0);
    const peak = series.reduce((best, cur) => (cur.totalRev > best.totalRev ? cur : best), series[0] ?? { date: '—', totalRev: 0, totalCnt: 0 });
    return {
      series,
      totalRev,
      totalCnt: winVouchers.length,
      avgDaily: dates.length > 0 ? totalRev / dates.length : 0,
      peakLabel: peak && peak.totalRev > 0 ? `${peak.date} (${fmtKwd(peak.totalRev, 0)} KWD)` : '—',
    };
  }, [today, voucherWindow, voucherMetric, filterVouchersWindow]);

  // ── 4. Bookings Chart (By Spa/Voucher/Course OR By Branch, 7d / 15d / 30d) ──
  const bookingsChartData = useMemo(() => {
    const dates = buildDateRange(today, bookingsWindow);
    const winBookings = filterBookingsWindow(bookingsWindow, 0);

    // By Type (daily stacked)
    const byDate = new Map<string, { spaRev: number; voucherRev: number; courseRev: number; spaCnt: number; voucherCnt: number; courseCnt: number }>();
    dates.forEach((d) => byDate.set(d, { spaRev: 0, voucherRev: 0, courseRev: 0, spaCnt: 0, voucherCnt: 0, courseCnt: 0 }));

    // By Branch (aggregated for the selected window)
    const byBranch = new Map<string, { branch: string; spaRev: number; voucherRev: number; courseRev: number; spaCnt: number; voucherCnt: number; courseCnt: number; totalRev: number; totalCnt: number }>();

    for (const b of winBookings) {
      const d = dateKey(b.appointment_start || b.created_at);
      const kind = classifyBookingType(b);
      const amt = bookingNetTotal(b);
      const br = normalizeBranchName(b.branch_name || 'Other Branch') || 'Other Branch';

      const slot = byDate.get(d);
      if (slot) {
        if (kind === 'spa') { slot.spaRev += amt; slot.spaCnt += 1; }
        else if (kind === 'voucher') { slot.voucherRev += amt; slot.voucherCnt += 1; }
        else { slot.courseRev += amt; slot.courseCnt += 1; }
      }

      let bSlot = byBranch.get(br);
      if (!bSlot) {
        bSlot = { branch: br, spaRev: 0, voucherRev: 0, courseRev: 0, spaCnt: 0, voucherCnt: 0, courseCnt: 0, totalRev: 0, totalCnt: 0 };
        byBranch.set(br, bSlot);
      }
      if (kind === 'spa') { bSlot.spaRev += amt; bSlot.spaCnt += 1; }
      else if (kind === 'voucher') { bSlot.voucherRev += amt; bSlot.voucherCnt += 1; }
      else { bSlot.courseRev += amt; bSlot.courseCnt += 1; }
      bSlot.totalRev += amt;
      bSlot.totalCnt += 1;
    }

    const byTypeSeries = dates.map((iso) => {
      const s = byDate.get(iso)!;
      return {
        date: shortDayLabel(iso),
        spa: bookingsMetric === 'revenue' ? Number(s.spaRev.toFixed(3)) : s.spaCnt,
        voucher: bookingsMetric === 'revenue' ? Number(s.voucherRev.toFixed(3)) : s.voucherCnt,
        course: bookingsMetric === 'revenue' ? Number(s.courseRev.toFixed(3)) : s.courseCnt,
      };
    });

    const byBranchSeries = Array.from(byBranch.values())
      .sort((a, b) => (bookingsMetric === 'revenue' ? b.totalRev - a.totalRev : b.totalCnt - a.totalCnt))
      .map((br) => ({
        branch: br.branch.replace(/ Branch$/i, ''),
        fullBranch: br.branch,
        spa: bookingsMetric === 'revenue' ? Number(br.spaRev.toFixed(3)) : br.spaCnt,
        voucher: bookingsMetric === 'revenue' ? Number(br.voucherRev.toFixed(3)) : br.voucherCnt,
        course: bookingsMetric === 'revenue' ? Number(br.courseRev.toFixed(3)) : br.courseCnt,
      }));

    return {
      byTypeSeries,
      byBranchSeries,
      totalCount: winBookings.length,
      spaCount: winBookings.filter((b) => classifyBookingType(b) === 'spa').length,
      voucherCount: winBookings.filter((b) => classifyBookingType(b) === 'voucher').length,
    };
  }, [today, bookingsWindow, bookingsMetric, filterBookingsWindow]);

  // ── 5. Branch Performance Analytics ──────────────────────────────────────────
  const branchPerformance = useMemo(() => {
    const map = new Map<string, { branch: string; bookings: number; revenue: number; discount: number; voucherBookings: number }>();
    branchNames.forEach((bn) => {
      map.set(bn, { branch: bn, bookings: 0, revenue: 0, discount: 0, voucherBookings: 0 });
    });

    for (const b of currentBookings) {
      const br = normalizeBranchName(b.branch_name || 'Other Branch') || 'Other Branch';
      let item = map.get(br);
      if (!item) {
        item = { branch: br, bookings: 0, revenue: 0, discount: 0, voucherBookings: 0 };
        map.set(br, item);
      }
      item.bookings += 1;
      item.revenue += bookingNetTotal(b);
      item.discount += bookingDiscount(b);
      if (classifyBookingType(b) === 'voucher') item.voucherBookings += 1;
    }

    const list = Array.from(map.values())
      .filter((x) => x.bookings > 0 || x.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue);
    const grandRev = list.reduce((s, x) => s + x.revenue, 0);
    return list.map((x, idx) => ({
      ...x,
      aov: x.bookings > 0 ? x.revenue / x.bookings : 0,
      sharePct: grandRev > 0 ? (x.revenue / grandRev) * 100 : 0,
      voucherPct: x.bookings > 0 ? (x.voucherBookings / x.bookings) * 100 : 0,
      color: BRANCH_COLORS[idx % BRANCH_COLORS.length],
    }));
  }, [currentBookings, branchNames]);

  // ── 6. Therapist Performance Analytics ───────────────────────────────────────
  const therapistPerformance = useMemo(() => {
    const map = new Map<string, { id: string; name: string; sessions: number; revenue: number; branches: Map<string, number> }>();

    for (const b of currentBookings) {
      const attrs = extractTherapistAttributions(b);
      for (const a of attrs) {
        const key = a.id.toLowerCase();
        let entry = map.get(key);
        if (!entry) {
          entry = { id: a.id, name: a.name, sessions: 0, revenue: 0, branches: new Map() };
          map.set(key, entry);
        }
        if (entry.name === 'Therapist' && a.name !== 'Therapist') entry.name = a.name;
        entry.sessions += a.sessions;
        entry.revenue += a.revenue;
        entry.branches.set(a.branch, (entry.branches.get(a.branch) ?? 0) + 1);
      }
    }

    const list = Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .map((t) => {
        let topBranch = '—';
        let topCount = 0;
        t.branches.forEach((cnt, br) => {
          if (cnt > topCount) { topCount = cnt; topBranch = br; }
        });
        return {
          id: t.id,
          name: t.name,
          sessions: t.sessions,
          revenue: t.revenue,
          avgPerSession: t.sessions > 0 ? t.revenue / t.sessions : 0,
          primaryBranch: topBranch,
        };
      });

    const maxRev = list[0]?.revenue ?? 1;
    return list.map((t) => ({ ...t, barPct: maxRev > 0 ? (t.revenue / maxRev) * 100 : 0 }));
  }, [currentBookings]);

  const filteredTherapists = useMemo(() => {
    const q = therapistSearch.trim().toLowerCase();
    const base = q
      ? therapistPerformance.filter(
          (t) => t.name.toLowerCase().includes(q) || t.primaryBranch.toLowerCase().includes(q),
        )
      : therapistPerformance;
    return showAllTherapists ? base : base.slice(0, 8);
  }, [therapistPerformance, therapistSearch, showAllTherapists]);

  // ── 7. Innovative Finance & Marketing Intelligence ───────────────────────────
  const insights = useMemo(() => {
    // A. Peak Day-of-Week Demand (Marketing)
    const weekday = WEEKDAY_LABELS.map((day, idx) => ({ day, idx, revenue: 0, bookings: 0 }));
    for (const b of currentBookings) {
      const iso = dateKey(b.appointment_start || b.created_at);
      const d = new Date(`${iso}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) continue;
      const w = d.getUTCDay();
      weekday[w].revenue += bookingNetTotal(b);
      weekday[w].bookings += 1;
    }
    const weekdaySeries = weekday.map((w) => ({
      day: w.day,
      revenue: Number(w.revenue.toFixed(3)),
      bookings: w.bookings,
    }));
    const busiestDay = weekdaySeries.reduce((best, c) => (c.revenue > best.revenue ? c : best), weekdaySeries[0]);
    const slowestDay = weekdaySeries.reduce((low, c) => (c.revenue < low.revenue ? c : low), weekdaySeries[0]);

    // B. Top 5 Best-Selling Services / Packages (Marketing)
    const svcMap = new Map<string, { name: string; count: number; revenue: number }>();
    for (const b of currentBookings) {
      const names = bookingServiceNames(b);
      const share = names.length > 0 ? bookingNetTotal(b) / names.length : 0;
      for (const nm of names) {
        const key = nm.toLowerCase();
        const cur = svcMap.get(key) ?? { name: nm, count: 0, revenue: 0 };
        cur.count += 1;
        cur.revenue += share;
        svcMap.set(key, cur);
      }
    }
    const topServices = Array.from(svcMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // C. Repeat vs New Customer Retention (Marketing)
    const customerCounts = new Map<string, number>();
    for (const b of currentBookings) {
      const raw = (b.raw ?? {}) as Record<string, any>;
      const cid = String(raw.customer_id || (b as any).customer_id || b.customer_phone || b.customer_name || '').trim().toLowerCase();
      if (!cid || cid === 'guest') continue;
      customerCounts.set(cid, (customerCounts.get(cid) ?? 0) + 1);
    }
    const uniqueClients = customerCounts.size;
    let repeatClients = 0;
    customerCounts.forEach((c) => { if (c >= 2) repeatClients += 1; });
    const repeatRate = uniqueClients > 0 ? (repeatClients / uniqueClients) * 100 : 0;

    // D. Payment Mix Donut (Finance)
    let spaMix = 0;
    let voucherMix = 0;
    let courseMix = 0;
    for (const b of currentBookings) {
      const k = classifyBookingType(b);
      const amt = bookingNetTotal(b);
      if (k === 'spa') spaMix += amt;
      else if (k === 'voucher') voucherMix += amt;
      else courseMix += amt;
    }
    const paymentMix = [
      { name: 'Direct Spa', value: Number(spaMix.toFixed(3)), color: CHART_PALETTE.emerald },
      { name: 'Gift Voucher', value: Number(voucherMix.toFixed(3)), color: CHART_PALETTE.violet },
      { name: 'Courses', value: Number(courseMix.toFixed(3)), color: CHART_PALETTE.sky },
    ].filter((x) => x.value > 0);

    // E. Discount Approver Breakdown (Finance)
    const approverMap = new Map<string, { name: string; count: number; amount: number }>();
    for (const b of currentBookings) {
      const disc = bookingDiscount(b);
      if (disc <= 0) continue;
      const who = bookingDiscountRequester(b);
      const cur = approverMap.get(who.toLowerCase()) ?? { name: who, count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += disc;
      approverMap.set(who.toLowerCase(), cur);
    }
    for (const v of currentVouchers) {
      const disc = num(v.discount);
      if (disc <= 0) continue;
      const who = String(v.discount_requested_by || 'Unspecified').trim() || 'Unspecified';
      const cur = approverMap.get(who.toLowerCase()) ?? { name: who, count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += disc;
      approverMap.set(who.toLowerCase(), cur);
    }
    const discountByApprover = Array.from(approverMap.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    // F. Deferred Voucher Liability (All unredeemed active/scheduled/partially_redeemed vouchers) (Finance)
    let deferredLiability = 0;
    let unredeemedCount = 0;
    let redeemedAllCount = 0;
    let expiredAllCount = 0;
    for (const v of vouchers) {
      const st = String(v.status || '').toLowerCase();
      if (st === 'active' || st === 'scheduled' || st === 'partially_redeemed') {
        deferredLiability += num(v.total_amount);
        unredeemedCount += 1;
      } else if (st === 'redeemed' || st === 'fulfilled') {
        redeemedAllCount += 1;
      } else if (st === 'expired') {
        expiredAllCount += 1;
      }
    }

    // G. Sales Channel Split (Online App vs Front Desk) (Marketing)
    let deskSales = 0;
    let onlineSales = 0;
    for (const v of currentVouchers) {
      const ch = String(v.payment_through || '').toLowerCase();
      if (ch.includes('desk') || ch.includes('reception')) deskSales += num(v.total_amount);
      else onlineSales += num(v.total_amount);
    }
    for (const b of currentBookings) {
      if (classifyBookingType(b) === 'voucher') continue;
      const raw = (b.raw ?? {}) as Record<string, any>;
      const ch = String(raw.payment_through || b.payment_through || '').toLowerCase();
      if (ch.includes('desk') || ch.includes('reception')) deskSales += bookingNetTotal(b);
      else onlineSales += bookingNetTotal(b);
    }
    const totalChannelSales = deskSales + onlineSales;
    const onlinePct = totalChannelSales > 0 ? (onlineSales / totalChannelSales) * 100 : 0;

    return {
      weekdaySeries,
      busiestDay,
      slowestDay,
      topServices,
      uniqueClients,
      repeatClients,
      repeatRate,
      paymentMix,
      discountByApprover,
      deferredLiability,
      unredeemedCount,
      redeemedAllCount,
      expiredAllCount,
      deskSales,
      onlineSales,
      onlinePct,
    };
  }, [currentBookings, currentVouchers, vouchers]);

  return (
    <DashboardShell>
      {/* Top Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title="Reports Overview"
          subtitle="Executive finance & marketing analytics across bookings, gift vouchers, branches, and therapists"
        />
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-card px-2.5 py-1.5 shadow-xs">
            <span className="text-[11px] font-semibold text-muted-foreground">Period:</span>
            <WindowSwitcher value={globalWindow} onChange={handleGlobalWindowChange} />
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            title="Refresh analytics"
            className="flex items-center gap-1.5 rounded-xl border border-border/60 bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/60 transition shadow-xs cursor-pointer"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin text-primary')} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => void loadData()} className="underline font-bold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && bookings.length === 0 && vouchers.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-3xl border border-border/60 bg-card py-24 text-muted-foreground">
          <Loader2 className="h-7 w-7 animate-spin text-primary mb-3" />
          <p className="text-sm font-semibold text-foreground">Building Reports Overview…</p>
          <p className="text-xs mt-1">Aggregating bookings, gift vouchers, branch & therapist performance</p>
        </div>
      ) : (
        <div className="mt-5 space-y-6">
          {/* ── 1. Executive KPI Strip ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Total Cash Revenue */}
            <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">Total Sales (Net Cash)</span>
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                {fmtKwd(kpis.curCashTotal)} <span className="text-xs font-semibold text-muted-foreground">KWD</span>
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <DeltaBadge delta={kpis.cashDelta} suffix={`vs prev ${globalWindow}d`} />
              </div>
            </div>

            {/* Completed Bookings Revenue */}
            <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">Completed Bookings</span>
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <CalendarCheck2 className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                {fmtKwd(kpis.curBookRev)} <span className="text-xs font-semibold text-muted-foreground">KWD</span>
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <DeltaBadge delta={kpis.bookDelta} suffix={`vs prev ${globalWindow}d`} />
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                  {kpis.bookCount} · Avg {fmtKwd(kpis.aov, 1)}
                </span>
              </div>
            </div>

            {/* Gift Voucher Sales */}
            <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">Gift Voucher Sales</span>
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
                  <Gift className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                {fmtKwd(kpis.curVoucherRev)} <span className="text-xs font-semibold text-muted-foreground">KWD</span>
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <DeltaBadge delta={kpis.voucherDelta} suffix={`vs prev ${globalWindow}d`} />
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                  {kpis.voucherCount} sold · {kpis.redemptionRate.toFixed(0)}% redeemed
                </span>
              </div>
            </div>

            {/* Discounts & Margin Impact */}
            <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">Discounts & Margin Impact</span>
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Percent className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                {fmtKwd(kpis.totalDisc)} <span className="text-xs font-semibold text-muted-foreground">KWD</span>
              </p>
              <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 font-bold text-amber-700 dark:text-amber-400">
                  {kpis.discRate.toFixed(1)}% of gross
                </span>
                <span className="text-muted-foreground">Last {globalWindow} days</span>
              </div>
            </div>
          </div>

          {/* ── 2. Overall Sales Up & Down (Line Chart) ── */}
          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Activity className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-foreground">Overall Sales Trend (Up & Down)</h2>
                  <p className="text-xs text-muted-foreground">
                    Daily net cash sales vs completed bookings & gift voucher sales · Avg{' '}
                    <strong className="text-foreground">{fmtKwd(avgDailySales, 2)} KWD/day</strong>
                  </p>
                </div>
              </div>
              <WindowSwitcher value={globalWindow} onChange={handleGlobalWindowChange} />
            </div>

            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={overallTrendData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={18}
                  />
                  <YAxis
                    tickFormatter={fmtCompactKwd}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    tickLine={false}
                    axisLine={false}
                    width={48}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                    formatter={(value: unknown, name: string) => [`${fmtKwd(Number(value ?? 0))} KWD`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {avgDailySales > 0 && (
                    <ReferenceLine
                      y={avgDailySales}
                      stroke={CHART_PALETTE.amber}
                      strokeDasharray="4 4"
                      label={{ value: 'Avg', position: 'insideTopRight', fontSize: 10, fill: CHART_PALETTE.amber }}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="total"
                    name="Total Net Sales"
                    stroke={CHART_PALETTE.primary}
                    strokeWidth={2.8}
                    dot={globalWindow <= 15 ? { r: 3.5 } : false}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="bookings"
                    name="Completed Bookings"
                    stroke={CHART_PALETTE.emerald}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="vouchers"
                    name="Gift Voucher Sales"
                    stroke={CHART_PALETTE.violet}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* ── 3. Voucher Sales Bar Chart + Bookings Chart (2-Column Grid) ── */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* i. Gift Voucher Sales Bar Chart */}
            <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs flex flex-col max-h-[460px]">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
                    <Gift className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">Gift Voucher Sales</h2>
                    <p className="text-xs text-muted-foreground">
                      Digital vs Physical vouchers · Last {voucherWindow} days
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl border border-border/70 bg-muted/40 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setVoucherMetric('revenue')}
                      className={cn(
                        'rounded-lg px-2 py-1 transition cursor-pointer',
                        voucherMetric === 'revenue' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground',
                      )}
                    >
                      KWD
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoucherMetric('count')}
                      className={cn(
                        'rounded-lg px-2 py-1 transition cursor-pointer',
                        voucherMetric === 'count' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground',
                      )}
                    >
                      Qty
                    </button>
                  </div>
                  <WindowSwitcher value={voucherWindow} onChange={setVoucherWindow} />
                </div>
              </div>

              <div className="h-[280px] w-full shrink-0">
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={voucherBarData.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10.5, fill: 'hsl(var(--muted-foreground))' }}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={16}
                    />
                    <YAxis
                      tickFormatter={voucherMetric === 'revenue' ? fmtCompactKwd : undefined}
                      tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        borderColor: 'hsl(var(--border))',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                      formatter={(value: unknown, name: string) => [
                        voucherMetric === 'revenue' ? `${fmtKwd(Number(value ?? 0))} KWD` : `${Number(value ?? 0)} vouchers`,
                        name,
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="digital" name="Digital Voucher" stackId="v" fill={CHART_PALETTE.violet} radius={[0, 0, 0, 0]} />
                    <Bar dataKey="physical" name="Physical Gift" stackId="v" fill={CHART_PALETTE.amber} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 pt-3 border-t border-border/50 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-[10.5px] text-muted-foreground block">Period Total</span>
                  <span className="font-bold text-foreground tabular-nums">{fmtKwd(voucherBarData.totalRev, 2)} KWD</span>
                </div>
                <div>
                  <span className="text-[10.5px] text-muted-foreground block">Avg / Day</span>
                  <span className="font-bold text-foreground tabular-nums">{fmtKwd(voucherBarData.avgDaily, 2)} KWD</span>
                </div>
                <div>
                  <span className="text-[10.5px] text-muted-foreground block">Peak Day</span>
                  <span className="font-bold text-foreground truncate block">{voucherBarData.peakLabel}</span>
                </div>
              </div>
            </div>

            {/* ii. Bookings Chart (By Spa/Voucher/Course OR By Branch) */}
            <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs flex flex-col max-h-[460px]">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <BarChart3 className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">Bookings Analytics</h2>
                    <p className="text-xs text-muted-foreground">
                      {bookingsView === 'type' ? 'By Spa / Voucher / Course' : 'By Branch'} · Last {bookingsWindow} days
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex rounded-xl border border-border/70 bg-muted/40 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setBookingsView('type')}
                      className={cn(
                        'rounded-lg px-2 py-1 transition cursor-pointer',
                        bookingsView === 'type' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground',
                      )}
                    >
                      Spa / Voucher
                    </button>
                    <button
                      type="button"
                      onClick={() => setBookingsView('branch')}
                      className={cn(
                        'rounded-lg px-2 py-1 transition cursor-pointer',
                        bookingsView === 'branch' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground',
                      )}
                    >
                      By Branch
                    </button>
                  </div>
                  <div className="inline-flex rounded-xl border border-border/70 bg-muted/40 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setBookingsMetric('revenue')}
                      className={cn(
                        'rounded-lg px-2 py-1 transition cursor-pointer',
                        bookingsMetric === 'revenue' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground',
                      )}
                    >
                      KWD
                    </button>
                    <button
                      type="button"
                      onClick={() => setBookingsMetric('count')}
                      className={cn(
                        'rounded-lg px-2 py-1 transition cursor-pointer',
                        bookingsMetric === 'count' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground',
                      )}
                    >
                      Qty
                    </button>
                  </div>
                  <WindowSwitcher value={bookingsWindow} onChange={setBookingsWindow} />
                </div>
              </div>

              <div className="h-[280px] w-full shrink-0">
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart
                    data={bookingsView === 'type' ? bookingsChartData.byTypeSeries : bookingsChartData.byBranchSeries}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                    <XAxis
                      dataKey={bookingsView === 'type' ? 'date' : 'branch'}
                      tick={{ fontSize: 10.5, fill: 'hsl(var(--muted-foreground))' }}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={bookingsView === 'type' ? 16 : 0}
                    />
                    <YAxis
                      tickFormatter={bookingsMetric === 'revenue' ? fmtCompactKwd : undefined}
                      tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        borderColor: 'hsl(var(--border))',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                      formatter={(value: unknown, name: string) => [
                        bookingsMetric === 'revenue' ? `${fmtKwd(Number(value ?? 0))} KWD` : `${Number(value ?? 0)} bookings`,
                        name,
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="spa" name="Spa Direct" stackId="b" fill={CHART_PALETTE.emerald} />
                    <Bar dataKey="voucher" name="Voucher Redeemed" stackId="b" fill={CHART_PALETTE.violet} />
                    <Bar dataKey="course" name="Courses" stackId="b" fill={CHART_PALETTE.sky} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 pt-3 border-t border-border/50 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-[10.5px] text-muted-foreground block">Total Bookings</span>
                  <span className="font-bold text-foreground tabular-nums">{bookingsChartData.totalCount.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10.5px] text-muted-foreground block">Direct Spa</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{bookingsChartData.spaCount.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10.5px] text-muted-foreground block">Voucher Redeemed</span>
                  <span className="font-bold text-violet-700 dark:text-violet-400 tabular-nums">{bookingsChartData.voucherCount.toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── 4. Branch & Therapist Performance (2-Column Grid) ── */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Branch Performance */}
            <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">Branch Performance</h2>
                    <p className="text-xs text-muted-foreground">
                      Revenue share, avg ticket (AOV), and voucher mix · Last {globalWindow} days
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold text-muted-foreground">
                  {branchPerformance.length} branches
                </span>
              </div>

              {branchPerformance.length === 0 ? (
                <p className="py-10 text-center text-xs text-muted-foreground">No branch sales data in this period.</p>
              ) : (
                <div className="space-y-3.5">
                  {branchPerformance.map((br) => (
                    <div key={br.branch} className="rounded-xl border border-border/50 bg-muted/15 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: br.color }} />
                          <span className="font-bold text-foreground truncate">{br.branch}</span>
                        </div>
                        <span className="font-extrabold text-foreground tabular-nums shrink-0">
                          {fmtKwd(br.revenue)} KWD
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${Math.max(3, br.sharePct)}%`, backgroundColor: br.color }}
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span>
                          <strong className="text-foreground">{br.bookings}</strong> bookings · Avg{' '}
                          <strong className="text-foreground">{fmtKwd(br.aov, 1)}</strong> KWD
                        </span>
                        <span>
                          {br.sharePct.toFixed(1)}% share · {br.voucherPct.toFixed(0)}% voucher
                          {br.discount > 0 ? ` · -${fmtKwd(br.discount, 1)} disc` : ''}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Therapist Performance Leaderboard */}
            <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Award className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">Therapist Performance</h2>
                    <p className="text-xs text-muted-foreground">
                      Completed sessions & net revenue attributed (bonus-ready) · Last {globalWindow} days
                    </p>
                  </div>
                </div>
                <div className="relative w-44">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={therapistSearch}
                    onChange={(e) => setTherapistSearch(e.target.value)}
                    placeholder="Filter therapist…"
                    className="h-8 w-full rounded-xl border border-border/70 bg-background pl-8 pr-2.5 text-xs outline-none focus:border-primary"
                  />
                </div>
              </div>

              {filteredTherapists.length === 0 ? (
                <p className="py-10 text-center text-xs text-muted-foreground">No therapist records found.</p>
              ) : (
                <div className="space-y-2.5 flex-1">
                  {filteredTherapists.map((t, idx) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-3 rounded-xl border border-border/40 bg-muted/10 px-3 py-2.5 text-xs"
                    >
                      <span
                        className={cn(
                          'grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[11px] font-extrabold',
                          idx === 0
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            : idx === 1
                            ? 'bg-slate-400/20 text-slate-700 dark:text-slate-300'
                            : idx === 2
                            ? 'bg-orange-500/20 text-orange-700 dark:text-orange-300'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-foreground truncate">{t.name}</span>
                          <span className="font-extrabold text-foreground tabular-nums shrink-0">
                            {fmtKwd(t.revenue)} KWD
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary/80"
                            style={{ width: `${Math.max(4, t.barPct)}%` }}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10.5px] text-muted-foreground">
                          <span className="truncate">{t.primaryBranch}</span>
                          <span className="tabular-nums shrink-0">
                            {t.sessions} session{t.sessions !== 1 ? 's' : ''} · Avg {fmtKwd(t.avgPerSession, 1)} KWD
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {therapistPerformance.length > 8 && !therapistSearch && (
                <button
                  type="button"
                  onClick={() => setShowAllTherapists((v) => !v)}
                  className="mt-3 text-xs font-semibold text-primary hover:underline self-center cursor-pointer"
                >
                  {showAllTherapists
                    ? 'Show Top 8 Therapists'
                    : `View All ${therapistPerformance.length} Therapists`}
                </button>
              )}
            </div>
          </div>

          {/* ── 5. Innovative Marketing & Finance Intelligence ── */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-foreground">
                Marketing & Finance Intelligence
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Marketing 1: Peak Day-of-Week Demand */}
              <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
                <div className="flex items-center gap-2 mb-3">
                  <div className="grid h-8 w-8 place-items-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                    <Flame className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-foreground">Peak Demand by Day of Week</h3>
                    <p className="text-[11px] text-muted-foreground">Target promos on slower weekdays</p>
                  </div>
                </div>
                <div className="h-[175px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={insights.weekdaySeries} margin={{ top: 6, right: 4, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                      <XAxis dataKey="day" tick={{ fontSize: 10.5, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
                      <YAxis tickFormatter={fmtCompactKwd} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          borderColor: 'hsl(var(--border))',
                          borderRadius: 12,
                          fontSize: 11.5,
                        }}
                        formatter={(value: unknown) => [`${fmtKwd(Number(value ?? 0))} KWD`, 'Revenue']}
                      />
                      <Bar dataKey="revenue" fill={CHART_PALETTE.rose} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-3 pt-2.5 border-t border-border/50 flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">
                    Peak: <strong className="text-foreground">{insights.busiestDay?.day ?? '—'}</strong>
                  </span>
                  <span className="text-muted-foreground">
                    Promo opportunity: <strong className="text-rose-600 dark:text-rose-400">{insights.slowestDay?.day ?? '—'}</strong>
                  </span>
                </div>
              </div>

              {/* Marketing 2: Top 5 Best-Selling Services & Repeat Client Rate */}
              <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="grid h-8 w-8 place-items-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-foreground">Top 5 Services & Retention</h3>
                      <p className="text-[11px] text-muted-foreground">Hero treatments for ad campaigns</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {insights.topServices.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">No service sales yet.</p>
                    ) : (
                      insights.topServices.map((s, idx) => (
                        <div key={s.name} className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate text-foreground font-medium">
                            <span className="text-muted-foreground mr-1.5">{idx + 1}.</span>
                            {s.name}
                          </span>
                          <span className="font-bold text-foreground tabular-nums shrink-0">
                            {fmtKwd(s.revenue, 1)} <span className="text-[10px] font-normal text-muted-foreground">({s.count})</span>
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-border/50 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-muted/30 p-2.5">
                    <div className="flex items-center gap-1 text-[10.5px] text-muted-foreground">
                      <Repeat className="h-3 w-3 text-emerald-500" />
                      <span>Repeat Clients</span>
                    </div>
                    <p className="mt-1 text-sm font-extrabold text-foreground tabular-nums">
                      {insights.repeatRate.toFixed(1)}%
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {insights.repeatClients} of {insights.uniqueClients} clients
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/30 p-2.5">
                    <div className="flex items-center gap-1 text-[10.5px] text-muted-foreground">
                      <Users className="h-3 w-3 text-sky-500" />
                      <span>Online vs Desk</span>
                    </div>
                    <p className="mt-1 text-sm font-extrabold text-foreground tabular-nums">
                      {insights.onlinePct.toFixed(0)}% Online
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {(100 - insights.onlinePct).toFixed(0)}% Front Desk
                    </p>
                  </div>
                </div>
              </div>

              {/* Finance 1: Revenue Mix, Deferred Voucher Liability & Discount Governance */}
              <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="grid h-8 w-8 place-items-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                      <CreditCard className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-foreground">Finance Mix & Voucher Float</h3>
                      <p className="text-[11px] text-muted-foreground">Deferred liability & discount governance</p>
                    </div>
                  </div>

                  {/* Mini Donut + Legend */}
                  <div className="flex items-center gap-3">
                    <div className="h-[110px] w-[110px] shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={insights.paymentMix.length > 0 ? insights.paymentMix : [{ name: 'None', value: 1, color: '#E2E8F0' }]}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={30}
                            outerRadius={48}
                            paddingAngle={2}
                          >
                            {(insights.paymentMix.length > 0 ? insights.paymentMix : [{ name: 'None', value: 1, color: '#E2E8F0' }]).map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(v: unknown) => `${fmtKwd(Number(v ?? 0))} KWD`} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-1.5 flex-1 text-xs">
                      {insights.paymentMix.map((m) => (
                        <div key={m.name} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-muted-foreground">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                            {m.name}
                          </span>
                          <span className="font-bold text-foreground tabular-nums">{fmtKwd(m.value, 1)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Deferred Liability & Discount Approvers */}
                <div className="mt-3 pt-3 border-t border-border/50 space-y-2.5">
                  <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 px-3 py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10.5px] font-semibold text-violet-700 dark:text-violet-300 block">
                        Deferred Voucher Liability (Unredeemed)
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {insights.unredeemedCount} active · {insights.redeemedAllCount} redeemed · {insights.expiredAllCount} expired
                      </span>
                    </div>
                    <span className="font-extrabold text-violet-700 dark:text-violet-300 tabular-nums shrink-0">
                      {fmtKwd(insights.deferredLiability, 1)} KWD
                    </span>
                  </div>

                  {insights.discountByApprover.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider">
                        <ShieldAlert className="h-3 w-3 text-amber-500" />
                        <span>Top Discount Approvers ({globalWindow}d)</span>
                      </div>
                      {insights.discountByApprover.slice(0, 3).map((d) => (
                        <div key={d.name} className="flex items-center justify-between text-[11px]">
                          <span className="text-foreground font-medium truncate">{d.name}</span>
                          <span className="font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                            -{fmtKwd(d.amount, 1)} KWD ({d.count})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {lastUpdated && (
            <p className="text-[11px] text-muted-foreground text-right">
              Last refreshed: {lastUpdated.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
