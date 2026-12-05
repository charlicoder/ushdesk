'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Download,
  Eye,
  Gift,
  Globe,
  Home,
  Lightbulb,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Repeat,
  Search,
  Smartphone,
  Sparkles,
  Store,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/dashboard/shell';
import { PageHeader } from '@/components/dashboard/page-header';
import { authedFetch } from '@/lib/authedFetch';
import { usePermissions } from '@/hooks/use-permissions';
import { PERMISSIONS } from '@/lib/permissions';
import { formatReportDate } from '@/lib/reportDate';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────────────────

interface AnalyticsKPIs {
  total_orders: number;
  paid_vouchers: number;
  redeemed_vouchers: number;
  active_vouchers: number;
  redemption_rate_pct: number;
  home_services_count: number;
  unique_customers: number;
  voucher_unique_customers: number;
  home_unique_customers: number;
  repeat_customers: number;
  repeat_customer_rate_pct: number;
  avg_frequency_per_customer: number;
  total_revenue_kwd: number;
  voucher_revenue_kwd: number;
  home_service_revenue_kwd: number;
  avg_order_value_kwd: number;
}

interface ChannelStat {
  channel: string;
  label: string;
  short_label: string;
  total: number;
  vouchers_count: number;
  redeemed_vouchers_count: number;
  home_services_count: number;
  unique_customers: number;
  revenue_kwd: number;
  voucher_revenue_kwd: number;
  home_service_revenue_kwd: number;
  share_pct: number;
}

interface DailyPoint {
  date: string;
  total_count: number;
  revenue_kwd: number;
  ushweb_count: number;
  ushweb_revenue_kwd: number;
  ushdesk_count: number;
  ushdesk_revenue_kwd: number;
  ushspa_count: number;
  ushspa_revenue_kwd: number;
  vouchers_count: number;
  home_services_count: number;
  unique_customers: number;
}

interface SegmentStat {
  segment: string;
  customers: number;
  revenue_kwd: number;
  orders: number;
}

interface CustomerVoucherDetail {
  voucher_id: string;
  voucher_number: string;
  status: string;
  is_redeemed: boolean;
  redeemed_at: string | null;
  redeemed_booking_id: string | null;
  channel: string;
  site_domain: string | null;
  total_amount: number;
  currency: string;
  service_name: string | null;
  branch_name: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  delivery_mode: string;
  gift_category: string;
  payment_provider: string | null;
  created_at: string;
}

interface CustomerHomeServiceDetail {
  booking_id: string;
  booking_number: string;
  status: string;
  payment_status: string;
  channel: string;
  total_amount: number;
  currency: string;
  service_name: string | null;
  branch_name: string | null;
  therapist_name: string | null;
  area: string | null;
  appointment_date: string | null;
  created_at: string;
}

interface CustomerRow {
  sender_key: string;
  sender_id?: string | null;
  name: string;
  phone: string;
  email: string;
  primary_channel: string;
  channels_used: string[];
  vouchers_count: number;
  redeemed_vouchers_count: number;
  active_vouchers_count: number;
  voucher_spent_kwd: number;
  home_services_count: number;
  home_service_spent_kwd: number;
  total_orders: number;
  frequency: number;
  total_spent_kwd: number;
  avg_order_value_kwd: number;
  favorite_service: string | null;
  first_activity_at: string;
  last_activity_at: string;
  segment: string;
  vouchers?: CustomerVoucherDetail[];
  home_services?: CustomerHomeServiceDetail[];
}

interface HomeServiceListRow {
  booking_id: string;
  booking_number: string;
  customer_key: string;
  customer_name: string;
  customer_phone: string;
  status: string;
  channel: string;
  service_name: string | null;
  therapist_name: string | null;
  area: string | null;
  total_amount: number;
  appointment_date: string | null;
  created_at: string;
}

interface HomeServicesSummary {
  total_bookings: number;
  unique_customers: number;
  revenue_kwd: number;
  avg_order_value_kwd: number;
  top_services: { name: string; count: number; revenue_kwd: number }[];
  recent_bookings: HomeServiceListRow[];
}

interface TopItem {
  name: string;
  vouchers_count: number;
  home_services_count: number;
  revenue_kwd: number;
}

interface PeakHour {
  hour: number;
  label: string;
  count: number;
}

interface MarketingRecommendation {
  id: string;
  priority: 'high' | 'medium' | 'low' | string;
  category: string;
  title: string;
  description: string;
  metric: string;
}

interface SyncRun {
  id: string;
  trigger_type: string;
  triggered_by: string | null;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  vouchers_fetched: number;
  vouchers_stored: number;
  home_services_stored?: number;
  error_message: string | null;
}

interface ScheduleInfo {
  enabled: boolean;
  hour: number;
  minute: number;
  timezone: string;
  time_label: string;
  next_run_at: string;
}

interface CustomerAnalyticsPayload {
  date_from: string;
  date_to: string;
  kpis: AnalyticsKPIs;
  channels: ChannelStat[];
  daily_trend: DailyPoint[];
  segments: SegmentStat[];
  customers: CustomerRow[];
  home_services: HomeServicesSummary;
  top_services: TopItem[];
  top_branches: TopItem[];
  delivery_modes: { on_activation: number; scheduled: number };
  gift_categories: { digital: number; physical: number };
  peak_hours: PeakHour[];
  marketing_recommendations: MarketingRecommendation[];
  last_sync: SyncRun | null;
  recent_syncs: SyncRun[];
  schedule: ScheduleInfo;
}

type DatePreset = '7' | '15' | '30' | 'custom';
type ViewTab = 'overview' | 'customers' | 'home-services' | 'growth';

const CHANNEL_COLORS = {
  ushweb: '#0ea5e9',  // sky
  ushdesk: '#f59e0b', // amber
  ushspa: '#8b5cf6',  // violet
} as const;

// ── Helpers ────────────────────────────────────────────────────────────────────

function fmtKwd(val: number): string {
  return `${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })} KWD`;
}

function formatReportDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const datePart = formatReportDate(iso);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return datePart;
  const timePart = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} ${timePart}`;
}

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function channelBadge(ch: string) {
  switch (ch) {
    case 'ushweb':
      return {
        label: 'USH Web',
        cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
        Icon: Globe,
      };
    case 'ushdesk':
      return {
        label: 'USH Desk',
        cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
        Icon: Store,
      };
    case 'ushspa':
      return {
        label: 'USH Spa App',
        cls: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25',
        Icon: Smartphone,
      };
    default:
      return {
        label: 'Other',
        cls: 'bg-muted text-muted-foreground border-border/50',
        Icon: Gift,
      };
  }
}

function segmentBadge(seg: string) {
  switch (seg) {
    case 'VIP / Champion':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case 'Repeat Customer':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    default:
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
  }
}

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function CustomerAnalyticsPage() {
  const { can, isAdmin } = usePermissions();
  const hasViewAccess =
    isAdmin || can(PERMISSIONS.ANALYTICS_CUSTOMERS) || can(PERMISSIONS.ANALYTICS);
  const hasSyncAccess = isAdmin || can(PERMISSIONS.ANALYTICS_SYNC);

  const [preset, setPreset] = useState<DatePreset>('30');
  const [customFrom, setCustomFrom] = useState<string>(isoDaysAgo(30));
  const [customTo, setCustomTo] = useState<string>(todayIso());
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<ViewTab>('overview');

  const [data, setData] = useState<CustomerAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncBanner, setSyncBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Customer table controls & pagination
  const [search, setSearch] = useState<string>('');
  const [segmentFilter, setSegmentFilter] = useState<string>('all');
  const [customerPage, setCustomerPage] = useState<number>(1);
  const [customerPageSize, setCustomerPageSize] = useState<number>(25);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(null);

  useEffect(() => {
    if (!selectedCustomer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedCustomer(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCustomer]);

  const openCustomerByKey = (senderKey: string) => {
    const found = (data?.customers ?? []).find((c) => c.sender_key === senderKey);
    if (found) setSelectedCustomer(found);
  };

  const fetchAnalytics = useCallback(async () => {
    if (!hasViewAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (preset === 'custom') {
        if (customFrom) qs.set('date_from', customFrom);
        if (customTo) qs.set('date_to', customTo);
      } else {
        qs.set('days', preset);
      }
      if (channelFilter !== 'all') qs.set('channel', channelFilter);
      if (categoryFilter !== 'all') qs.set('category', categoryFilter);

      const res = await authedFetch(`/uanr/api/v1/analytics/customers/gift-vouchers/?${qs.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.detail || json?.error?.message || `Request failed (${res.status})`);
      }
      setData(json?.data ?? json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer analytics');
    } finally {
      setLoading(false);
    }
  }, [hasViewAccess, preset, customFrom, customTo, channelFilter, categoryFilter]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleManualSync = async () => {
    if (!hasSyncAccess || syncing) return;
    setSyncing(true);
    setSyncBanner(null);
    try {
      const res = await authedFetch('/uanr/api/v1/analytics/customers/sync/', {
        method: 'POST',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.detail || json?.error?.message || `Sync failed (${res.status})`);
      }
      setSyncBanner({
        type: 'ok',
        text: json?.message || 'Analytics data synced successfully.',
      });
      await fetchAnalytics();
    } catch (err) {
      setSyncBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to run manual sync.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const filteredCustomers = useMemo(() => {
    const list = data?.customers ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((c) => {
      if (segmentFilter !== 'all' && c.segment !== segmentFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.favorite_service || '').toLowerCase().includes(q)
      );
    });
  }, [data?.customers, search, segmentFilter]);

  useEffect(() => {
    setCustomerPage(1);
  }, [search, segmentFilter, preset, customFrom, customTo, channelFilter, categoryFilter, customerPageSize]);

  const totalCustomerPages = Math.max(1, Math.ceil(filteredCustomers.length / customerPageSize));
  const safeCustomerPage = Math.min(customerPage, totalCustomerPages);
  const paginatedCustomers = useMemo(() => {
    const start = (safeCustomerPage - 1) * customerPageSize;
    return filteredCustomers.slice(start, start + customerPageSize);
  }, [filteredCustomers, safeCustomerPage, customerPageSize]);

  const pageNumbers = useMemo(() => {
    const pages: (number | 'ellipsis')[] = [];
    if (totalCustomerPages <= 7) {
      for (let i = 1; i <= totalCustomerPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (safeCustomerPage > 3) pages.push('ellipsis');
      const start = Math.max(2, safeCustomerPage - 1);
      const end = Math.min(totalCustomerPages - 1, safeCustomerPage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (safeCustomerPage < totalCustomerPages - 2) pages.push('ellipsis');
      pages.push(totalCustomerPages);
    }
    return pages;
  }, [totalCustomerPages, safeCustomerPage]);

  const handleExportCustomersCsv = () => {
    if (!filteredCustomers.length) return;
    downloadCsv(
      `customer-analytics-${data?.date_from || 'from'}-to-${data?.date_to || 'to'}.csv`,
      [
        'Customer Name',
        'Phone',
        'Email',
        'Segment',
        'Primary Channel',
        'Paid Vouchers',
        'Redeemed Vouchers',
        'Active Vouchers',
        'Voucher Spend (KWD)',
        'Home Services',
        'Home Service Spend (KWD)',
        'Total Orders',
        'Total Spent (KWD)',
        'AOV (KWD)',
        'Favorite Service',
        'First Activity',
        'Last Activity',
      ],
      filteredCustomers.map((c) => [
        c.name,
        c.phone,
        c.email,
        c.segment,
        c.primary_channel,
        c.vouchers_count,
        c.redeemed_vouchers_count,
        c.active_vouchers_count,
        c.voucher_spent_kwd.toFixed(3),
        c.home_services_count,
        c.home_service_spent_kwd.toFixed(3),
        c.total_orders,
        c.total_spent_kwd.toFixed(3),
        c.avg_order_value_kwd.toFixed(3),
        c.favorite_service || '',
        formatReportDate(c.first_activity_at),
        formatReportDate(c.last_activity_at),
      ]),
    );
  };

  const handleCopyPhone = (phone: string) => {
    if (!phone) return;
    navigator.clipboard?.writeText(phone);
    setCopiedPhone(phone);
    setTimeout(() => setCopiedPhone(null), 1800);
  };

  // ── Access Guard ─────────────────────────────────────────────────────────────
  if (!hasViewAccess) {
    return (
      <DashboardShell>
        <div className="mx-auto mt-16 max-w-md rounded-2xl border border-border/60 bg-card p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-foreground">Access Restricted</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Customer Analytics is restricted to Administrators and staff granted the{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">deskmenu.analytics.customers</code>{' '}
            permission.
          </p>
        </div>
      </DashboardShell>
    );
  }

  const kpis = data?.kpis;
  const ushweb = data?.channels.find((c) => c.channel === 'ushweb');
  const maxHourCount = Math.max(1, ...(data?.peak_hours ?? []).map((h) => h.count));
  const totalHourVolume = (data?.peak_hours ?? []).reduce((acc, h) => acc + h.count, 0);

  return (
    <DashboardShell>
      {/* Header Row */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <PageHeader
          title="Customer Analytics"
          subtitle="Paid gift vouchers (with redemption tracking) and paid home services across ushspa.co, ushwellness.com, USH Desk, and USH Spa App"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-card px-3 py-2 text-xs text-muted-foreground shadow-xs">
            <Clock className="h-3.5 w-3.5 text-primary" />
            <span>
              Last sync:{' '}
              <strong className="text-foreground">
                {data?.last_sync?.completed_at
                  ? formatReportDateTime(data.last_sync.completed_at)
                  : 'Not synced yet'}
              </strong>
              {data?.schedule?.enabled && (
                <span className="ml-1.5 text-[11px] text-muted-foreground/80">
                  · Nightly {data.schedule.time_label} ({data.schedule.timezone})
                </span>
              )}
            </span>
          </div>

          {hasSyncAccess && (
            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncing}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm transition hover:opacity-90 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} />
              <span>{syncing ? 'Syncing Latest Data…' : 'Sync Now'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Sync Result Banner */}
      {syncBanner && (
        <div
          className={cn(
            'mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium',
            syncBanner.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
          )}
        >
          <div className="flex items-center gap-2">
            {syncBanner.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{syncBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setSyncBanner(null)}
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs xl:flex-row xl:items-center xl:justify-between">
        {/* Date Presets + Custom Range */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-border/60 bg-muted/30 p-1">
            {(
              [
                { id: '7', label: 'Last 7d' },
                { id: '15', label: 'Last 15d' },
                { id: '30', label: 'Last 30d' },
                { id: 'custom', label: 'Custom' },
              ] as { id: DatePreset; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer',
                  preset === opt.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
              />
            </div>
          )}
        </div>

        {/* Channel & Type Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            <option value="all">Paid Vouchers &amp; Home Services</option>
            <option value="gift_voucher">Paid Gift Vouchers Only</option>
            <option value="home_service">Home Services Only</option>
          </select>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            <option value="all">All Channels</option>
            <option value="ushweb">USH Web (ushspa.co / ushwellness.com)</option>
            <option value="ushdesk">USH Desk (In-Branch)</option>
            <option value="ushspa">USH Spa (Mobile App)</option>
          </select>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="mt-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
          <div className="flex items-center justify-between">
            <span>{error}</span>
            <button
              type="button"
              onClick={fetchAnalytics}
              className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* KPI Strip (Paid Only) */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          title="Unique Customers"
          value={loading ? '—' : String(kpis?.unique_customers ?? 0)}
          sub={
            kpis
              ? `${kpis.voucher_unique_customers} voucher · ${kpis.home_unique_customers} home service`
              : ''
          }
          icon={Users}
          accent="text-primary bg-primary/10"
        />
        <KpiCard
          title="Total Paid Revenue"
          value={loading ? '—' : fmtKwd(kpis?.total_revenue_kwd ?? 0)}
          sub={kpis ? `${kpis.total_orders} paid orders · AOV ${fmtKwd(kpis.avg_order_value_kwd)}` : ''}
          icon={Wallet}
          accent="text-emerald-600 bg-emerald-500/10"
        />
        <KpiCard
          title="Paid Gift Vouchers"
          value={loading ? '—' : String(kpis?.paid_vouchers ?? 0)}
          sub={
            kpis
              ? `${kpis.redeemed_vouchers} redeemed (${kpis.redemption_rate_pct}%) · ${fmtKwd(kpis.voucher_revenue_kwd)}`
              : ''
          }
          icon={Gift}
          accent="text-sky-600 bg-sky-500/10"
        />
        <KpiCard
          title="Home Services"
          value={loading ? '—' : String(kpis?.home_services_count ?? 0)}
          sub={
            kpis
              ? `${kpis.home_unique_customers} clients · ${fmtKwd(kpis.home_service_revenue_kwd)}`
              : ''
          }
          icon={Home}
          accent="text-teal-600 bg-teal-500/10"
        />
        <KpiCard
          title="Customer Frequency"
          value={loading ? '—' : `${kpis?.avg_frequency_per_customer ?? 0}x`}
          sub={
            kpis
              ? `${kpis.repeat_customers} repeat buyers (${kpis.repeat_customer_rate_pct}% rate)`
              : ''
          }
          icon={Repeat}
          accent="text-violet-600 bg-violet-500/10"
        />
        <KpiCard
          title="USH Web Buyers"
          value={loading ? '—' : String(ushweb?.unique_customers ?? 0)}
          sub={
            ushweb
              ? `${ushweb.total} paid (${ushweb.share_pct}% share) · ${fmtKwd(ushweb.revenue_kwd)}`
              : 'ushspa.co / ushwellness.com'
          }
          icon={Globe}
          accent="text-amber-600 bg-amber-500/10"
        />
      </div>

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap items-center gap-1.5 rounded-2xl border border-border/60 bg-card p-1.5 shadow-xs">
        {(
          [
            { id: 'overview', label: 'Overview & Channels', Icon: BarChart3 },
            {
              id: 'customers',
              label: `Customers (${data?.customers.length ?? 0})`,
              Icon: Users,
            },
            {
              id: 'home-services',
              label: `Home Services (${data?.home_services?.total_bookings ?? 0})`,
              Icon: Home,
            },
            {
              id: 'growth',
              label: 'Marketing & Sales Plan',
              Icon: Lightbulb,
            },
          ] as { id: ViewTab; label: string; Icon: React.ElementType }[]
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={cn(
              'flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer',
              activeTab === id
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
            )}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ── TAB 1: OVERVIEW & CHANNELS ─────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="mt-5 space-y-5">
          {/* Channel Breakdown Cards */}
          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Channel Breakdown — ushspa.co / ushwellness.com vs USH Desk vs USH Spa App
                </h3>
                <p className="text-xs text-muted-foreground">
                  Paid gift vouchers (with redemptions) and paid home services by sales channel
                </p>
              </div>
              {data && (
                <span className="rounded-full bg-muted px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                  {formatReportDate(data.date_from)} – {formatReportDate(data.date_to)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {(data?.channels ?? []).map((ch) => {
                const badge = channelBadge(ch.channel);
                const Icon = badge.Icon;
                const barColor =
                  ch.channel === 'ushweb'
                    ? 'bg-sky-500'
                    : ch.channel === 'ushdesk'
                    ? 'bg-amber-500'
                    : 'bg-violet-500';
                return (
                  <div
                    key={ch.channel}
                    className="rounded-2xl border border-border/60 bg-background/60 p-4 transition hover:border-primary/40"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold',
                          badge.cls,
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {ch.short_label}
                      </span>
                      <span className="text-xs font-bold text-muted-foreground">{ch.share_pct}% share</span>
                    </div>

                    <p className="mt-2 text-[11px] text-muted-foreground">{ch.label}</p>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[11px] text-muted-foreground">Unique Customers</p>
                        <p className="text-lg font-extrabold text-foreground">{ch.unique_customers}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted-foreground">Paid Revenue</p>
                        <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                          {fmtKwd(ch.revenue_kwd)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted-foreground">Gift Vouchers</p>
                        <p className="text-xs font-bold text-foreground">
                          {ch.vouchers_count}{' '}
                          <span className="font-normal text-muted-foreground">
                            ({ch.redeemed_vouchers_count} used)
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted-foreground">Home Services</p>
                        <p className="text-xs font-bold text-foreground">
                          {ch.home_services_count}{' '}
                          <span className="font-normal text-muted-foreground">
                            ({fmtKwd(ch.home_service_revenue_kwd)})
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Channel share progress bar */}
                    <div className="mt-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn('h-full rounded-full transition-all', barColor)}
                          style={{ width: `${Math.min(100, ch.share_pct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Daily Trend (Stacked by Channel: USH Web / USH Desk / USH Spa) + Peak Hours */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <div className="xl:col-span-2 rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
              <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Daily Paid Volume by Channel
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Hover any bar for per-channel counts, paid revenue, vouchers vs home services, and unique buyers
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: CHANNEL_COLORS.ushweb }} /> USH Web
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: CHANNEL_COLORS.ushdesk }} /> USH Desk
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: CHANNEL_COLORS.ushspa }} /> USH Spa App
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                {(data?.daily_trend ?? []).length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={(data?.daily_trend ?? []).map((d) => ({
                        ...d,
                        shortDate: `${d.date.slice(5, 7)}/${d.date.slice(8, 10)}`,
                      }))}
                      margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
                      <XAxis
                        dataKey="shortDate"
                        tick={{ fontSize: 10, fill: 'currentColor' }}
                        className="text-muted-foreground"
                        tickLine={false}
                        axisLine={false}
                        minTickGap={16}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 10, fill: 'currentColor' }}
                        className="text-muted-foreground"
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        content={<DailyChannelBarTooltip />}
                        cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                      />
                      <Bar
                        dataKey="ushweb_count"
                        name="USH Web"
                        stackId="channels"
                        fill={CHANNEL_COLORS.ushweb}
                        maxBarSize={28}
                      />
                      <Bar
                        dataKey="ushdesk_count"
                        name="USH Desk"
                        stackId="channels"
                        fill={CHANNEL_COLORS.ushdesk}
                        maxBarSize={28}
                      />
                      <Bar
                        dataKey="ushspa_count"
                        name="USH Spa App"
                        stackId="channels"
                        fill={CHANNEL_COLORS.ushspa}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                    No paid orders in selected period.
                  </div>
                )}
              </div>
            </div>

            {/* Peak Hours & Delivery Split */}
            <div className="flex flex-col gap-5">
              <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
                <h3 className="text-sm font-bold text-foreground">Peak Buying Hours (Kuwait)</h3>
                <p className="mb-3 text-xs text-muted-foreground">
                  Optimal hours for Instagram / Snapchat / WhatsApp ads
                </p>
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data?.peak_hours ?? []}
                      margin={{ top: 4, right: 4, left: -24, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.18)" />
                      <XAxis
                        dataKey="hour"
                        tickFormatter={(h) => (Number(h) % 6 === 0 ? `${h}h` : '')}
                        tick={{ fontSize: 10, fill: 'currentColor' }}
                        className="text-muted-foreground"
                        tickLine={false}
                        axisLine={false}
                        interval={0}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 10, fill: 'currentColor' }}
                        className="text-muted-foreground"
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        content={<PeakHourBarTooltip maxCount={maxHourCount} totalCount={totalHourVolume} />}
                        cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={14}>
                        {(data?.peak_hours ?? []).map((h) => (
                          <Cell
                            key={h.hour}
                            fill={
                              h.count === maxHourCount && h.count > 0
                                ? '#881337'
                                : 'rgba(136, 19, 55, 0.42)'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground">Voucher Delivery</p>
                  <p className="mt-1 text-xs text-foreground">
                    Instant: <strong>{data?.delivery_modes.on_activation ?? 0}</strong>
                  </p>
                  <p className="text-xs text-foreground">
                    Scheduled: <strong>{data?.delivery_modes.scheduled ?? 0}</strong>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground">Voucher Format</p>
                  <p className="mt-1 text-xs text-foreground">
                    Digital: <strong>{data?.gift_categories.digital ?? 0}</strong>
                  </p>
                  <p className="text-xs text-foreground">
                    Physical: <strong>{data?.gift_categories.physical ?? 0}</strong>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Top Services & Top Branches */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <TopTableCard title="Top Services (Vouchers & Home Services)" items={data?.top_services ?? []} />
            <TopTableCard title="Top Branches by Paid Revenue" items={data?.top_branches ?? []} />
          </div>
        </div>
      )}

      {/* ── TAB 2: CUSTOMERS LEADERBOARD (PAGINATED) ───────────────────────────── */}
      {activeTab === 'customers' && (
        <div className="mt-5 rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer name, phone, email, or service…"
                className="w-full rounded-xl border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value)}
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground"
              >
                <option value="all">All Segments</option>
                <option value="VIP / Champion">VIP / Champion</option>
                <option value="Repeat Customer">Repeat Customer</option>
                <option value="One-Time Buyer">One-Time Buyer</option>
              </select>

              <button
                type="button"
                onClick={handleExportCustomersCsv}
                disabled={!filteredCustomers.length}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-bold text-foreground hover:bg-muted/60 cursor-pointer disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 pr-3">Customer</th>
                  <th className="px-3 py-3">Segment</th>
                  <th className="px-3 py-3">Channel</th>
                  <th className="px-3 py-3 text-right">Paid Vouchers</th>
                  <th className="px-3 py-3 text-right">Redeemed (Used)</th>
                  <th className="px-3 py-3 text-right">Home Services</th>
                  <th className="px-3 py-3 text-right">Frequency</th>
                  <th className="px-3 py-3 text-right">Total Spent</th>
                  <th className="px-3 py-3">Favorite Service</th>
                  <th className="px-3 py-3 text-right">Last Activity</th>
                  <th className="pl-3 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {paginatedCustomers.map((c) => {
                  const badge = channelBadge(c.primary_channel);
                  const ChIcon = badge.Icon;
                  return (
                    <tr
                      key={c.sender_key}
                      onClick={() => setSelectedCustomer(c)}
                      className="hover:bg-muted/40 transition cursor-pointer"
                    >
                      <td className="py-3 pr-3">
                        <p className="font-bold text-foreground hover:text-primary transition">{c.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {c.phone || '—'}
                          {c.email ? ` · ${c.email}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold',
                            segmentBadge(c.segment),
                          )}
                        >
                          {c.segment}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold',
                            badge.cls,
                          )}
                        >
                          <ChIcon className="h-3 w-3" />
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-foreground">
                        {c.vouchers_count}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold',
                            c.redeemed_vouchers_count > 0
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-muted text-muted-foreground',
                          )}
                        >
                          {c.redeemed_vouchers_count} / {c.vouchers_count}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-teal-600 dark:text-teal-400">
                        {c.home_services_count}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-foreground">{c.frequency}x</td>
                      <td className="px-3 py-3 text-right font-extrabold text-foreground">
                        {fmtKwd(c.total_spent_kwd)}
                      </td>
                      <td className="max-w-[180px] truncate px-3 py-3 text-muted-foreground">
                        {c.favorite_service || '—'}
                      </td>
                      <td className="px-3 py-3 text-right text-muted-foreground">
                        {formatReportDate(c.last_activity_at)}
                      </td>
                      <td className="pl-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCustomer(c);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary transition cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!paginatedCustomers.length && (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-muted-foreground">
                      No paid customers found for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {filteredCustomers.length > 0 && (
            <div className="mt-4 flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between text-xs">
              <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                <span>
                  Showing{' '}
                  <strong className="text-foreground">
                    {(safeCustomerPage - 1) * customerPageSize + 1}
                  </strong>
                  –
                  <strong className="text-foreground">
                    {Math.min(safeCustomerPage * customerPageSize, filteredCustomers.length)}
                  </strong>{' '}
                  of <strong className="text-foreground">{filteredCustomers.length}</strong> customers
                </span>

                <label className="inline-flex items-center gap-1.5">
                  <span>Rows:</span>
                  <select
                    value={customerPageSize}
                    onChange={(e) => setCustomerPageSize(Number(e.target.value))}
                    className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-semibold text-foreground"
                  >
                    <option value={15}>15</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCustomerPage((p) => Math.max(1, p - 1))}
                  disabled={safeCustomerPage <= 1}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 font-semibold text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>

                {pageNumbers.map((pg, idx) =>
                  pg === 'ellipsis' ? (
                    <span key={`e-${idx}`} className="px-2 text-muted-foreground">
                      …
                    </span>
                  ) : (
                    <button
                      key={pg}
                      type="button"
                      onClick={() => setCustomerPage(pg)}
                      className={cn(
                        'min-w-[30px] rounded-lg px-2.5 py-1.5 font-bold transition cursor-pointer',
                        pg === safeCustomerPage
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'border border-border bg-background text-foreground hover:bg-muted',
                      )}
                    >
                      {pg}
                    </button>
                  ),
                )}

                <button
                  type="button"
                  onClick={() => setCustomerPage((p) => Math.min(totalCustomerPages, p + 1))}
                  disabled={safeCustomerPage >= totalCustomerPages}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 font-semibold text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: HOME SERVICES ───────────────────────────────────────────────── */}
      {activeTab === 'home-services' && (
        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Paid Home Services"
              value={String(data?.home_services?.total_bookings ?? 0)}
              sub="Completed & paid home bookings"
              icon={Home}
              accent="text-teal-600 bg-teal-500/10"
            />
            <KpiCard
              title="Unique Home Clients"
              value={String(data?.home_services?.unique_customers ?? 0)}
              sub="Distinct customers booked"
              icon={Users}
              accent="text-primary bg-primary/10"
            />
            <KpiCard
              title="Home Service Revenue"
              value={fmtKwd(data?.home_services?.revenue_kwd ?? 0)}
              sub="Total paid revenue"
              icon={Wallet}
              accent="text-emerald-600 bg-emerald-500/10"
            />
            <KpiCard
              title="Home Service AOV"
              value={fmtKwd(data?.home_services?.avg_order_value_kwd ?? 0)}
              sub="Average spend per booking"
              icon={TrendingUp}
              accent="text-sky-600 bg-sky-500/10"
            />
          </div>

          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <h3 className="mb-3 text-sm font-bold text-foreground">
              Paid Home Service Bookings ({data?.home_services?.recent_bookings.length ?? 0})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 pr-3">Booking #</th>
                    <th className="px-3 py-3">Customer</th>
                    <th className="px-3 py-3">Channel</th>
                    <th className="px-3 py-3">Service</th>
                    <th className="px-3 py-3">Therapist</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3 text-right">Amount</th>
                    <th className="pl-3 py-3 text-right">Appointment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {(data?.home_services?.recent_bookings ?? []).map((hb) => {
                    const badge = channelBadge(hb.channel);
                    return (
                      <tr
                        key={hb.booking_id}
                        onClick={() => openCustomerByKey(hb.customer_key)}
                        className="hover:bg-muted/40 transition cursor-pointer"
                      >
                        <td className="py-3 pr-3 font-mono text-[11px] font-bold text-primary whitespace-nowrap">
                          {hb.booking_number || hb.booking_id.slice(0, 8)}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-bold text-foreground">{hb.customer_name}</p>
                          <p className="text-[11px] text-muted-foreground">{hb.customer_phone || '—'}</p>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-lg border px-2 py-0.5 text-[10px] font-bold',
                              badge.cls,
                            )}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="max-w-[200px] truncate px-3 py-3 font-medium text-foreground">
                          {hb.service_name || 'Home Service'}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">{hb.therapist_name || '—'}</td>
                        <td className="px-3 py-3">
                          <span className="inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold capitalize text-emerald-700 dark:text-emerald-300">
                            {hb.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-extrabold text-foreground whitespace-nowrap">
                          {fmtKwd(hb.total_amount)}
                        </td>
                        <td className="pl-3 py-3 text-right text-muted-foreground whitespace-nowrap">
                          {formatReportDateTime(hb.appointment_date || hb.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                  {!(data?.home_services?.recent_bookings.length) && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-muted-foreground">
                        No paid home service bookings in this date range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 4: MARKETING & SALES GROWTH PLAN ───────────────────────────────── */}
      {activeTab === 'growth' && (
        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(data?.segments ?? []).map((seg) => (
              <div
                key={seg.segment}
                className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                      segmentBadge(seg.segment),
                    )}
                  >
                    {seg.segment === 'VIP / Champion' && <Crown className="h-3 w-3" />}
                    {seg.segment}
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {seg.orders} paid orders
                  </span>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-foreground">{seg.customers}</p>
                <p className="text-[11px] text-muted-foreground">
                  Paid Revenue: <strong className="text-foreground">{fmtKwd(seg.revenue_kwd)}</strong>
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <div className="mb-4 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Live Marketing &amp; Sales Action Plan
                </h3>
                <p className="text-xs text-muted-foreground">
                  Data-driven opportunities from your paid gift voucher &amp; home service performance
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {(data?.marketing_recommendations ?? []).map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-2xl border border-border/60 bg-background/60 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                      {rec.category}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                        rec.priority === 'high'
                          ? 'bg-rose-500/15 text-rose-600'
                          : rec.priority === 'medium'
                          ? 'bg-amber-500/15 text-amber-600'
                          : 'bg-emerald-500/15 text-emerald-600',
                      )}
                    >
                      {rec.priority} impact
                    </span>
                  </div>
                  <h4 className="mt-2 text-sm font-bold text-foreground">{rec.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{rec.description}</p>
                  <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary">
                    <TrendingUp className="h-3.5 w-3.5" />
                    <span>{rec.metric}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <h3 className="text-sm font-bold text-foreground">
              Recommended Marketing &amp; Sales Analytics Roadmap (Next Phases)
            </h3>
            <p className="mb-4 text-xs text-muted-foreground">
              High-ROI growth initiatives built on paid customer behavior
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[
                {
                  title: '1. Unredeemed Voucher Expiry Nudges',
                  desc: 'Alert recipients 14 days before their 60-day paid voucher expires to drive bookings, branch utilization, and add-on/extra-minute upsells.',
                  impact: '+20% Add-on Upsell',
                },
                {
                  title: '2. Home Service → Gift Voucher Cross-Sell',
                  desc: 'Promote Home Service Gift Vouchers to your top paid home service clients after completed visits.',
                  impact: 'Higher LTV & Referrals',
                },
                {
                  title: '3. Recipient-to-Customer Conversion',
                  desc: 'Track how many redeemed gift voucher recipients return within 90 days to book a paid spa or home service.',
                  impact: 'Viral Acquisition KPI',
                },
                {
                  title: '4. UTM & Campaign Attribution',
                  desc: 'Capture UTM source/campaign (Instagram, Snapchat, Google, Influencers) on ushspa.co & ushwellness.com checkout to measure exact ROAS.',
                  impact: 'Exact Ad ROAS',
                },
                {
                  title: '5. Occasion & Holiday Cohort Reminders',
                  desc: 'Remind past gift buyers 7 days before the same date next year (birthdays, Mother’s Day, Eid, anniversaries) with scheduled delivery.',
                  impact: '+30% Repeat Gifting',
                },
                {
                  title: '6. VIP Tier & Corporate Bulk Packages',
                  desc: 'Target VIP / Champion buyers (3+ paid orders or 100+ KWD) with corporate gift bundles and concierge priority booking.',
                  impact: 'Higher AOV & Retention',
                },
              ].map((plan) => (
                <div
                  key={plan.title}
                  className="flex flex-col justify-between rounded-xl border border-border/50 bg-muted/20 p-4"
                >
                  <div>
                    <h4 className="text-xs font-bold text-foreground">{plan.title}</h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{plan.desc}</p>
                  </div>
                  <div className="mt-3 flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    <span>{plan.impact}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Customer Detail Popup Modal ────────────────────────────────────────── */}
      {selectedCustomer && (
        <CustomerDetailModal
          customer={selectedCustomer}
          dateRangeLabel={
            data ? `${formatReportDate(data.date_from)} – ${formatReportDate(data.date_to)}` : ''
          }
          copiedPhone={copiedPhone}
          onCopyPhone={handleCopyPhone}
          onClose={() => setSelectedCustomer(null)}
        />
      )}
    </DashboardShell>
  );
}

// ── Subcomponents ──────────────────────────────────────────────────────────────

function DailyChannelBarTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: DailyPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const weekday = (() => {
    const d = new Date(`${row.date}T12:00:00`);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { weekday: 'long' });
  })();

  return (
    <div className="rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md p-3.5 shadow-xl text-xs min-w-[250px]">
      <div className="flex items-center justify-between gap-3 pb-2 mb-2 border-b border-border/50">
        <div>
          <p className="font-bold text-foreground text-sm">{formatReportDate(row.date)}</p>
          <p className="text-[11px] text-muted-foreground">{weekday || 'Daily Paid Summary'}</p>
        </div>
        <span className="font-mono font-extrabold text-primary text-sm">
          {fmtKwd(row.revenue_kwd)}
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: CHANNEL_COLORS.ushweb }} />
            USH Web
          </span>
          <span className="font-mono font-semibold text-foreground">
            {fmtKwd(row.ushweb_revenue_kwd)} ({row.ushweb_count})
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: CHANNEL_COLORS.ushdesk }} />
            USH Desk
          </span>
          <span className="font-mono font-semibold text-foreground">
            {fmtKwd(row.ushdesk_revenue_kwd)} ({row.ushdesk_count})
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: CHANNEL_COLORS.ushspa }} />
            USH Spa App
          </span>
          <span className="font-mono font-semibold text-foreground">
            {fmtKwd(row.ushspa_revenue_kwd)} ({row.ushspa_count})
          </span>
        </div>
      </div>

      <div className="mt-2.5 pt-2 border-t border-border/50 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span>Total Paid: <strong className="text-foreground">{row.total_count}</strong></span>
        <span>Unique Buyers: <strong className="text-foreground">{row.unique_customers}</strong></span>
        <span>Gift Vouchers: <strong className="text-foreground">{row.vouchers_count}</strong></span>
        <span>Home Services: <strong className="text-teal-600 dark:text-teal-400">{row.home_services_count}</strong></span>
      </div>
    </div>
  );
}

function PeakHourBarTooltip({
  active,
  payload,
  maxCount,
  totalCount,
}: {
  active?: boolean;
  payload?: Array<{ payload?: PeakHour }>;
  maxCount: number;
  totalCount: number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const sharePct = totalCount > 0 ? ((row.count / totalCount) * 100).toFixed(1) : '0.0';
  const isPeak = row.count === maxCount && row.count > 0;

  return (
    <div className="rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md p-3 shadow-xl text-xs min-w-[200px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-border/50">
        <div>
          <p className="font-bold text-foreground text-sm">
            {row.label} – {String(row.hour).padStart(2, '0')}:59
          </p>
          <p className="text-[11px] text-muted-foreground">Kuwait Time (UTC+3)</p>
        </div>
        {isPeak && (
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
            Peak
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-4 text-[11px]">
        <span className="text-muted-foreground">Paid Orders</span>
        <span className="font-mono font-bold text-foreground">{row.count}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-[11px]">
        <span className="text-muted-foreground">Share of Period</span>
        <span className="font-mono font-bold text-primary">{sharePct}%</span>
      </div>
    </div>
  );
}

function CustomerDetailModal({
  customer,
  dateRangeLabel,
  copiedPhone,
  onCopyPhone,
  onClose,
}: {
  customer: CustomerRow;
  dateRangeLabel: string;
  copiedPhone: string | null;
  onCopyPhone: (phone: string) => void;
  onClose: () => void;
}) {
  const initialsText =
    customer.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'C';
  const waDigits = customer.phone.replace(/\D/g, '');
  const vouchers = customer.vouchers ?? [];
  const homeServices = customer.home_services ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="relative shrink-0 border-b border-border/60 bg-gradient-to-r from-primary/15 via-primary/5 to-emerald-500/10 p-5 sm:p-6">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-card/80 text-muted-foreground hover:bg-muted hover:text-foreground transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex flex-col gap-4 pr-10 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-base font-extrabold text-primary border border-primary/20">
                {initialsText}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-extrabold text-foreground">{customer.name}</h3>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold',
                      segmentBadge(customer.segment),
                    )}
                  >
                    {customer.segment === 'VIP / Champion' && <Crown className="h-3 w-3" />}
                    {customer.segment}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  {customer.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5" />
                      {customer.phone}
                    </span>
                  )}
                  {customer.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" />
                      {customer.email}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {customer.phone && (
                <button
                  type="button"
                  onClick={() => onCopyPhone(customer.phone)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedPhone === customer.phone ? 'Copied' : 'Copy Phone'}
                </button>
              )}
              {waDigits && (
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              )}
            </div>
          </div>

          {/* 4-Metric Summary Strip */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-border/70 bg-card/80 p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Total Paid Spend</p>
              <p className="mt-1 text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                {fmtKwd(customer.total_spent_kwd)}
              </p>
              <p className="text-[10px] text-muted-foreground">AOV: {fmtKwd(customer.avg_order_value_kwd)}</p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card/80 p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Paid Vouchers &amp; Used</p>
              <p className="mt-1 text-base font-extrabold text-foreground">
                {customer.vouchers_count} paid ({customer.redeemed_vouchers_count} used)
              </p>
              <p className="text-[10px] text-muted-foreground">
                Spend: {fmtKwd(customer.voucher_spent_kwd)}
              </p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card/80 p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Home Services</p>
              <p className="mt-1 text-base font-extrabold text-teal-600 dark:text-teal-400">
                {customer.home_services_count} booking{customer.home_services_count === 1 ? '' : 's'}
              </p>
              <p className="text-[10px] text-muted-foreground">
                Spend: {fmtKwd(customer.home_service_spent_kwd)}
              </p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card/80 p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Favorite Service</p>
              <p
                className="mt-1 truncate text-xs font-extrabold text-foreground"
                title={customer.favorite_service || '—'}
              >
                {customer.favorite_service || '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                {formatReportDate(customer.first_activity_at)} → {formatReportDate(customer.last_activity_at)}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Channels Used */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Channels Used:
              </span>
              {customer.channels_used.map((ch) => {
                const b = channelBadge(ch);
                const Icon = b.Icon;
                return (
                  <span
                    key={ch}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold',
                      b.cls,
                    )}
                  >
                    <Icon className="h-3 w-3" />
                    {b.label}
                  </span>
                );
              })}
            </div>
            {dateRangeLabel && (
              <span className="text-[11px] font-semibold text-muted-foreground">
                Period: {dateRangeLabel}
              </span>
            )}
          </div>

          {/* Paid Gift Vouchers (with Redemption info) */}
          <div>
            <h4 className="mb-3 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <span>
                Paid Gift Vouchers ({vouchers.length}) · {customer.redeemed_vouchers_count} Redeemed (Used)
              </span>
            </h4>

            {vouchers.length > 0 ? (
              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/60 bg-muted/40 text-[10px] font-bold uppercase text-muted-foreground">
                    <tr>
                      <th className="p-3">Voucher #</th>
                      <th className="p-3">Status / Redemption</th>
                      <th className="p-3">Channel</th>
                      <th className="p-3">Service / Branch</th>
                      <th className="p-3">Recipient</th>
                      <th className="p-3 text-right">Amount</th>
                      <th className="p-3 text-right">Purchased</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {vouchers.map((v) => {
                      const b = channelBadge(v.channel);
                      return (
                        <tr key={v.voucher_id} className="hover:bg-muted/20 transition">
                          <td className="p-3 font-mono text-[11px] font-bold text-primary whitespace-nowrap">
                            {v.voucher_number || v.voucher_id.slice(0, 8)}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize',
                                v.is_redeemed
                                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
                              )}
                            >
                              {v.is_redeemed ? 'Redeemed (Used)' : v.status.replace(/_/g, ' ')}
                            </span>
                            {v.is_redeemed && v.redeemed_at && (
                              <p className="mt-0.5 text-[10px] text-muted-foreground">
                                Used: {formatReportDateTime(v.redeemed_at)}
                              </p>
                            )}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-lg border px-2 py-0.5 text-[10px] font-bold',
                                b.cls,
                              )}
                            >
                              {b.label}
                            </span>
                          </td>
                          <td className="p-3">
                            <p className="max-w-[180px] truncate font-semibold text-foreground" title={v.service_name || '—'}>
                              {v.service_name || '—'}
                            </p>
                            {v.branch_name && (
                              <p className="text-[10px] text-muted-foreground">{v.branch_name}</p>
                            )}
                          </td>
                          <td className="p-3">
                            <p className="font-medium text-foreground">{v.recipient_name || '—'}</p>
                            {v.recipient_phone && (
                              <p className="text-[10px] text-muted-foreground">{v.recipient_phone}</p>
                            )}
                          </td>
                          <td className="p-3 text-right font-bold text-foreground whitespace-nowrap">
                            {fmtKwd(v.total_amount)}
                          </td>
                          <td className="p-3 text-right text-muted-foreground whitespace-nowrap">
                            {formatReportDateTime(v.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No paid gift vouchers in this period.
              </div>
            )}
          </div>

          {/* Paid Home Services */}
          <div>
            <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Paid Home Services ({homeServices.length})
            </h4>

            {homeServices.length > 0 ? (
              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/60 bg-muted/40 text-[10px] font-bold uppercase text-muted-foreground">
                    <tr>
                      <th className="p-3">Booking #</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Channel</th>
                      <th className="p-3">Service</th>
                      <th className="p-3">Therapist</th>
                      <th className="p-3 text-right">Amount</th>
                      <th className="p-3 text-right">Appointment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {homeServices.map((hs) => {
                      const b = channelBadge(hs.channel);
                      return (
                        <tr key={hs.booking_id} className="hover:bg-muted/20 transition">
                          <td className="p-3 font-mono text-[11px] font-bold text-primary whitespace-nowrap">
                            {hs.booking_number || hs.booking_id.slice(0, 8)}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span className="inline-flex rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-bold capitalize text-teal-700 dark:text-teal-300">
                              {hs.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-lg border px-2 py-0.5 text-[10px] font-bold',
                                b.cls,
                              )}
                            >
                              {b.label}
                            </span>
                          </td>
                          <td className="max-w-[180px] truncate p-3 font-semibold text-foreground">
                            {hs.service_name || 'Home Service'}
                          </td>
                          <td className="p-3 text-muted-foreground">{hs.therapist_name || '—'}</td>
                          <td className="p-3 text-right font-bold text-foreground whitespace-nowrap">
                            {fmtKwd(hs.total_amount)}
                          </td>
                          <td className="p-3 text-right text-muted-foreground whitespace-nowrap">
                            {formatReportDateTime(hs.appointment_date || hs.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No paid home service bookings in this period.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ElementType;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs transition hover:border-primary/30">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{title}</p>
        <div className={cn('flex h-8 w-8 items-center justify-center rounded-xl', accent)}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-2.5 text-xl font-extrabold tracking-tight text-foreground">{value}</p>
      {sub && <p className="mt-1 text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function TopTableCard({ title, items }: { title: string; items: TopItem[] }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
      <h3 className="mb-3 text-sm font-bold text-foreground">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border/60 text-[11px] font-bold uppercase text-muted-foreground">
              <th className="py-2 pr-2">Name</th>
              <th className="px-2 py-2 text-right">Vouchers</th>
              <th className="px-2 py-2 text-right">Home Svc</th>
              <th className="pl-2 py-2 text-right">Paid Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {items.map((it) => (
              <tr key={it.name}>
                <td className="max-w-[240px] truncate py-2.5 pr-2 font-semibold text-foreground">
                  {it.name}
                </td>
                <td className="px-2 py-2.5 text-right font-bold text-sky-600 dark:text-sky-400">
                  {it.vouchers_count}
                </td>
                <td className="px-2 py-2.5 text-right font-bold text-teal-600 dark:text-teal-400">
                  {it.home_services_count}
                </td>
                <td className="pl-2 py-2.5 text-right font-bold text-foreground">
                  {fmtKwd(it.revenue_kwd)}
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-muted-foreground">
                  No data in selected period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
