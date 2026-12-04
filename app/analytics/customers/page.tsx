'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  Eye,
  Globe,
  Gift,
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
  Target,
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
  total_vouchers: number;
  success_vouchers: number;
  pending_vouchers: number;
  conversion_rate_pct: number;
  unique_customers: number;
  success_unique_customers: number;
  pending_only_customers: number;
  repeat_customers: number;
  repeat_customer_rate_pct: number;
  avg_frequency_per_customer: number;
  total_revenue_kwd: number;
  pending_revenue_kwd: number;
  avg_order_value_kwd: number;
}

interface ChannelStat {
  channel: string;
  label: string;
  short_label: string;
  total: number;
  success: number;
  pending: number;
  unique_customers: number;
  revenue_kwd: number;
  pending_revenue_kwd: number;
  conversion_rate_pct: number;
  share_pct: number;
}

interface DailyPoint {
  date: string;
  success_count: number;
  pending_count: number;
  total_count: number;
  revenue_kwd: number;
  ushweb_count: number;
  ushdesk_count: number;
  ushspa_count: number;
  unique_customers: number;
}

interface SegmentStat {
  segment: string;
  customers: number;
  revenue_kwd: number;
  vouchers: number;
}

interface CustomerVoucherDetail {
  voucher_id: string;
  voucher_number: string;
  status: string;
  voucher_bucket: 'success' | 'pending' | string;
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

interface CustomerRow {
  sender_key: string;
  sender_id?: string | null;
  name: string;
  phone: string;
  email: string;
  primary_channel: string;
  channels_used: string[];
  success_count: number;
  pending_count: number;
  total_count: number;
  frequency: number;
  total_spent_kwd: number;
  pending_amount_kwd: number;
  avg_order_value_kwd: number;
  favorite_service: string | null;
  first_voucher_at: string;
  last_voucher_at: string;
  segment: string;
  vouchers?: CustomerVoucherDetail[];
}

interface AbandonedLead {
  sender_key: string;
  name: string;
  phone: string;
  email: string;
  channel: string;
  voucher_number: string;
  pending_count: number;
  pending_amount_kwd: number;
  service_name: string | null;
  branch_name: string | null;
  last_attempt_at: string;
}

interface TopItem {
  name: string;
  success_count: number;
  pending_count: number;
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
  abandoned_leads: AbandonedLead[];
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
type ViewTab = 'overview' | 'customers' | 'leads' | 'growth';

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
    case 'Repeat Gifter':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'One-Time Buyer':
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
    default:
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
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
  const [bucketFilter, setBucketFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<ViewTab>('overview');

  const [data, setData] = useState<CustomerAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncBanner, setSyncBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Customer table controls
  const [search, setSearch] = useState<string>('');
  const [segmentFilter, setSegmentFilter] = useState<string>('all');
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
      if (bucketFilter !== 'all') qs.set('bucket', bucketFilter);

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
  }, [hasViewAccess, preset, customFrom, customTo, channelFilter, bucketFilter]);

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

  const handleExportCustomersCsv = () => {
    if (!filteredCustomers.length) return;
    downloadCsv(
      `customer-voucher-analytics-${data?.date_from || 'from'}-to-${data?.date_to || 'to'}.csv`,
      [
        'Customer Name',
        'Phone',
        'Email',
        'Segment',
        'Primary Channel',
        'Success Vouchers',
        'Pending Vouchers',
        'Frequency',
        'Total Spent (KWD)',
        'Pending Amount (KWD)',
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
        c.success_count,
        c.pending_count,
        c.frequency,
        c.total_spent_kwd.toFixed(3),
        c.pending_amount_kwd.toFixed(3),
        c.avg_order_value_kwd.toFixed(3),
        c.favorite_service || '',
        formatReportDate(c.first_voucher_at),
        formatReportDate(c.last_voucher_at),
      ]),
    );
  };

  const handleExportLeadsCsv = () => {
    const leads = data?.abandoned_leads ?? [];
    if (!leads.length) return;
    downloadCsv(
      `pending-voucher-leads-${data?.date_from || 'from'}-to-${data?.date_to || 'to'}.csv`,
      [
        'Customer Name',
        'Phone',
        'Email',
        'Channel',
        'Latest Voucher #',
        'Pending Count',
        'Amount at Risk (KWD)',
        'Service',
        'Branch',
        'Last Attempt',
      ],
      leads.map((l) => [
        l.name,
        l.phone,
        l.email,
        l.channel,
        l.voucher_number,
        l.pending_count,
        l.pending_amount_kwd.toFixed(3),
        l.service_name || '',
        l.branch_name || '',
        formatReportDateTime(l.last_attempt_at),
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
  const maxDailyTotal = Math.max(1, ...(data?.daily_trend ?? []).map((d) => d.total_count));
  const maxHourCount = Math.max(1, ...(data?.peak_hours ?? []).map((h) => h.count));

  return (
    <DashboardShell>
      {/* Header Row */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <PageHeader
          title="Customer Gift Voucher Analytics"
          subtitle="Site buyers (ushspa.co & ushwellness.com), multi-channel conversion, purchase frequency, and marketing recovery insights"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Last Sync & Nightly Schedule Pill */}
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
              className={cn(
                'inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm transition hover:opacity-90 cursor-pointer disabled:opacity-60',
              )}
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

        {/* Channel & Status Filters */}
        <div className="flex flex-wrap items-center gap-2">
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

          <select
            value={bucketFilter}
            onChange={(e) => setBucketFilter(e.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            <option value="all">Success &amp; Pending Vouchers</option>
            <option value="success">Success Only (Paid)</option>
            <option value="pending">Pending Only (Abandoned)</option>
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

      {/* Empty Sync Prompt */}
      {!loading && !error && data && data.last_sync === null && (
        <div className="mt-5 flex flex-col items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 sm:flex-row">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-foreground">No analytics snapshot synced yet</p>
              <p className="text-xs text-muted-foreground">
                The nightly job runs automatically at {data.schedule.time_label} ({data.schedule.timezone}). Click{' '}
                <strong>Sync Now</strong> to pull the latest gift voucher data into ushanr immediately.
              </p>
            </div>
          </div>
          {hasSyncAccess && (
            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncing}
              className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer shrink-0"
            >
              {syncing ? 'Syncing…' : 'Run Initial Sync'}
            </button>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          title="Unique Customers"
          value={loading ? '—' : String(kpis?.unique_customers ?? 0)}
          sub={
            kpis
              ? `${kpis.success_unique_customers} paid · ${kpis.pending_only_customers} pending-only`
              : ''
          }
          icon={Users}
          accent="text-primary bg-primary/10"
        />
        <KpiCard
          title="Gift Vouchers"
          value={loading ? '—' : String(kpis?.total_vouchers ?? 0)}
          sub={
            kpis
              ? `${kpis.success_vouchers} success · ${kpis.pending_vouchers} pending (${kpis.conversion_rate_pct}% conv.)`
              : ''
          }
          icon={Gift}
          accent="text-emerald-600 bg-emerald-500/10"
        />
        <KpiCard
          title="Total Spent (Success)"
          value={loading ? '—' : fmtKwd(kpis?.total_revenue_kwd ?? 0)}
          sub={kpis ? `Avg Order Value: ${fmtKwd(kpis.avg_order_value_kwd)}` : ''}
          icon={Wallet}
          accent="text-sky-600 bg-sky-500/10"
        />
        <KpiCard
          title="Pending Revenue at Risk"
          value={loading ? '—' : fmtKwd(kpis?.pending_revenue_kwd ?? 0)}
          sub={kpis ? `${kpis.pending_only_customers} recoverable leads` : ''}
          icon={AlertTriangle}
          accent="text-rose-600 bg-rose-500/10"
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
              ? `${ushweb.total} vouchers (${ushweb.share_pct}% share) · ${fmtKwd(ushweb.revenue_kwd)}`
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
              id: 'leads',
              label: `Pending Lead Recovery (${data?.abandoned_leads.length ?? 0})`,
              Icon: Target,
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
                  Comparing paid vs pending gift vouchers, unique buyers, revenue, and checkout conversion by channel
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
                        <p className="text-[11px] text-muted-foreground">Conversion Rate</p>
                        <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                          {ch.conversion_rate_pct}%
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted-foreground">Paid Revenue</p>
                        <p className="text-sm font-bold text-foreground">{fmtKwd(ch.revenue_kwd)}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted-foreground">Pending / At Risk</p>
                        <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
                          {fmtKwd(ch.pending_revenue_kwd)}
                        </p>
                      </div>
                    </div>

                    {/* Visual conversion bar */}
                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                        <span>{ch.success} Success</span>
                        <span>{ch.pending} Pending</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-rose-500/20">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${Math.min(100, ch.conversion_rate_pct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Daily Trend + Peak Hours */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            {/* Daily Trend */}
            <div className="xl:col-span-2 rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-foreground">Daily Gift Voucher Volume</h3>
                  <p className="text-xs text-muted-foreground">
                    Green = Success (Paid) · Rose = Pending (Incomplete checkout)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Success
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" /> Pending
                  </span>
                </div>
              </div>

              <div className="flex h-52 items-end gap-1 overflow-x-auto pb-2 pt-4">
                {(data?.daily_trend ?? []).map((d) => {
                  const succH = Math.round((d.success_count / maxDailyTotal) * 160);
                  const pendH = Math.round((d.pending_count / maxDailyTotal) * 160);
                  return (
                    <div
                      key={d.date}
                      className="group relative flex min-w-[16px] flex-1 flex-col items-center justify-end"
                      title={`${formatReportDate(d.date)} • ${d.success_count} success (${fmtKwd(d.revenue_kwd)}) • ${d.pending_count} pending • ${d.unique_customers} customers`}
                    >
                      <div className="flex w-full max-w-[22px] flex-col justify-end overflow-hidden rounded-t-md">
                        {pendH > 0 && (
                          <div
                            className="w-full bg-rose-400/80 transition group-hover:bg-rose-500"
                            style={{ height: `${Math.max(3, pendH)}px` }}
                          />
                        )}
                        {succH > 0 && (
                          <div
                            className="w-full bg-emerald-500 transition group-hover:bg-emerald-600"
                            style={{ height: `${Math.max(3, succH)}px` }}
                          />
                        )}
                        {succH === 0 && pendH === 0 && (
                          <div className="h-[2px] w-full bg-border/60" />
                        )}
                      </div>
                      <span className="mt-1.5 text-[9px] text-muted-foreground">
                        {d.date.slice(8, 10)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Peak Hours & Delivery Split */}
            <div className="flex flex-col gap-5">
              <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
                <h3 className="text-sm font-bold text-foreground">Peak Buying Hours (Kuwait)</h3>
                <p className="mb-3 text-xs text-muted-foreground">
                  Optimal hours for Instagram / Snapchat / WhatsApp ads
                </p>
                <div className="flex h-28 items-end gap-0.5">
                  {(data?.peak_hours ?? []).map((h) => {
                    const barH = Math.round((h.count / maxHourCount) * 88);
                    return (
                      <div
                        key={h.hour}
                        className="flex flex-1 flex-col items-center justify-end"
                        title={`${h.label} Kuwait — ${h.count} vouchers`}
                      >
                        <div
                          className={cn(
                            'w-full rounded-t-sm transition',
                            h.count === maxHourCount && h.count > 0
                              ? 'bg-primary'
                              : 'bg-primary/35 hover:bg-primary/70',
                          )}
                          style={{ height: `${Math.max(2, barH)}px` }}
                        />
                        {h.hour % 6 === 0 && (
                          <span className="mt-1 text-[9px] text-muted-foreground">{h.hour}h</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground">Delivery Mode (Paid)</p>
                  <p className="mt-1 text-xs text-foreground">
                    Instant: <strong>{data?.delivery_modes.on_activation ?? 0}</strong>
                  </p>
                  <p className="text-xs text-foreground">
                    Scheduled: <strong>{data?.delivery_modes.scheduled ?? 0}</strong>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground">Gift Format (Paid)</p>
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
            <TopTableCard title="Top Gifted Services" items={data?.top_services ?? []} />
            <TopTableCard title="Top Branches by Gift Voucher Sales" items={data?.top_branches ?? []} />
          </div>
        </div>
      )}

      {/* ── TAB 2: CUSTOMERS LEADERBOARD ───────────────────────────────────────── */}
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
                <option value="Repeat Gifter">Repeat Gifter</option>
                <option value="One-Time Buyer">One-Time Buyer</option>
                <option value="Pending Lead">Pending Lead</option>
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
                  <th className="px-3 py-3 text-right">Success</th>
                  <th className="px-3 py-3 text-right">Pending</th>
                  <th className="px-3 py-3 text-right">Frequency</th>
                  <th className="px-3 py-3 text-right">Total Spent</th>
                  <th className="px-3 py-3 text-right">AOV</th>
                  <th className="px-3 py-3">Favorite Service</th>
                  <th className="px-3 py-3 text-right">Last Activity</th>
                  <th className="pl-3 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredCustomers.map((c) => {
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
                      <td className="px-3 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {c.success_count}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">
                        {c.pending_count}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-foreground">{c.frequency}x</td>
                      <td className="px-3 py-3 text-right font-extrabold text-foreground">
                        {fmtKwd(c.total_spent_kwd)}
                      </td>
                      <td className="px-3 py-3 text-right text-muted-foreground">
                        {fmtKwd(c.avg_order_value_kwd)}
                      </td>
                      <td className="max-w-[200px] truncate px-3 py-3 text-muted-foreground">
                        {c.favorite_service || '—'}
                      </td>
                      <td className="px-3 py-3 text-right text-muted-foreground">
                        {formatReportDate(c.last_voucher_at)}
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
                {!filteredCustomers.length && (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-muted-foreground">
                      No customers found for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 3: PENDING LEAD RECOVERY ───────────────────────────────────────── */}
      {activeTab === 'leads' && (
        <div className="mt-5 rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Pending / Abandoned Checkout Recovery Queue
              </h3>
              <p className="text-xs text-muted-foreground">
                Customers who initiated a gift voucher (on ushspa.co / ushwellness.com, app, or desk) without completing payment
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportLeadsCsv}
              disabled={!(data?.abandoned_leads.length)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-bold text-foreground hover:bg-muted/60 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export Leads CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 pr-3">Lead</th>
                  <th className="px-3 py-3">Channel</th>
                  <th className="px-3 py-3">Voucher #</th>
                  <th className="px-3 py-3">Service</th>
                  <th className="px-3 py-3 text-right">Attempts</th>
                  <th className="px-3 py-3 text-right">Amount at Risk</th>
                  <th className="px-3 py-3">Last Attempt</th>
                  <th className="pl-3 py-3 text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {(data?.abandoned_leads ?? []).map((lead) => {
                  const badge = channelBadge(lead.channel);
                  const waDigits = lead.phone.replace(/\D/g, '');
                  return (
                    <tr
                      key={lead.sender_key}
                      onClick={() => openCustomerByKey(lead.sender_key)}
                      className="hover:bg-muted/40 transition cursor-pointer"
                    >
                      <td className="py-3 pr-3">
                        <p className="font-bold text-foreground hover:text-primary transition">{lead.name}</p>
                        <p className="text-[11px] text-muted-foreground">{lead.phone || lead.email || '—'}</p>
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
                      <td className="px-3 py-3 font-mono text-[11px] text-muted-foreground">
                        {lead.voucher_number}
                      </td>
                      <td className="max-w-[200px] truncate px-3 py-3 text-muted-foreground">
                        {lead.service_name || '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-foreground">{lead.pending_count}</td>
                      <td className="px-3 py-3 text-right font-extrabold text-rose-600 dark:text-rose-400">
                        {fmtKwd(lead.pending_amount_kwd)}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {formatReportDateTime(lead.last_attempt_at)}
                      </td>
                      <td className="pl-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          {lead.phone && (
                            <button
                              type="button"
                              onClick={() => handleCopyPhone(lead.phone)}
                              className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold hover:bg-muted cursor-pointer"
                            >
                              <Copy className="h-3 w-3" />
                              {copiedPhone === lead.phone ? 'Copied' : 'Copy'}
                            </button>
                          )}
                          {waDigits && (
                            <a
                              href={`https://wa.me/${waDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              <MessageCircle className="h-3 w-3" />
                              WhatsApp
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!(data?.abandoned_leads.length) && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-muted-foreground">
                      Great news — no unrecovered pending leads in this date range.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 4: MARKETING & SALES GROWTH PLAN ───────────────────────────────── */}
      {activeTab === 'growth' && (
        <div className="mt-5 space-y-5">
          {/* Customer Segments */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
                    {seg.vouchers} vouchers
                  </span>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-foreground">{seg.customers}</p>
                <p className="text-[11px] text-muted-foreground">
                  Paid Revenue: <strong className="text-foreground">{fmtKwd(seg.revenue_kwd)}</strong>
                </p>
              </div>
            ))}
          </div>

          {/* Data-Driven Recommendations */}
          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <div className="mb-4 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Live Marketing &amp; Sales Action Plan
                </h3>
                <p className="text-xs text-muted-foreground">
                  Auto-generated opportunities based on your selected date range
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

          {/* Strategic Marketing Roadmap for Sales & Marketing Team */}
          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <h3 className="text-sm font-bold text-foreground">
              Recommended Marketing &amp; Sales Analytics Roadmap (Next Phases)
            </h3>
            <p className="mb-4 text-xs text-muted-foreground">
              High-ROI growth capabilities you can unlock next using this analytics foundation
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[
                {
                  title: '1. Automated 2-Hour Cart Recovery',
                  desc: 'Trigger an automated WhatsApp reminder template 2 hours after a pending gift voucher on ushspa.co / ushwellness.com with a 1-tap KNET/Apple Pay link.',
                  impact: '+15–25% Web Conversion',
                },
                {
                  title: '2. Recipient-to-Customer Conversion',
                  desc: 'Track how many gift voucher recipients return within 90 days to book a paid appointment or buy a voucher themselves — measuring true viral ROI.',
                  impact: 'Viral Acquisition KPI',
                },
                {
                  title: '3. UTM & Campaign Attribution',
                  desc: 'Capture UTM source/campaign (Instagram, Snapchat, Google, Influencers) on ushspa.co & ushwellness.com checkout to measure exact ROAS per campaign.',
                  impact: 'Exact Ad ROAS',
                },
                {
                  title: '4. Occasion & Holiday Cohort Reminders',
                  desc: 'Remind past gift buyers 7 days before the same date next year (birthdays, Mother’s Day, Eid, anniversaries) with pre-filled scheduled delivery.',
                  impact: '+30% Repeat Gifting',
                },
                {
                  title: '5. VIP Gifter Tier & Corporate Packages',
                  desc: 'Target VIP / Champion buyers (3+ vouchers or 100+ KWD) with corporate bulk gift bundles and exclusive concierge perks.',
                  impact: 'Higher AOV & LTV',
                },
                {
                  title: '6. Unredeemed Voucher Expiry Nudges',
                  desc: 'Alert recipients 14 days before their 60-day voucher expires to drive bookings, increase branch utilization, and upsell add-ons/extra minutes.',
                  impact: '+20% Add-on Upsell',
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

            {/* Quick Contact Actions */}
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
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Pending / At Risk</p>
              <p className="mt-1 text-base font-extrabold text-rose-600 dark:text-rose-400">
                {fmtKwd(customer.pending_amount_kwd)}
              </p>
              <p className="text-[10px] text-muted-foreground">
                {customer.pending_count} pending voucher{customer.pending_count === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card/80 p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Voucher Activity</p>
              <p className="mt-1 text-base font-extrabold text-foreground">
                {customer.total_count} total ({customer.frequency}x)
              </p>
              <p className="text-[10px] text-muted-foreground">
                {customer.success_count} success · {customer.pending_count} pending
              </p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card/80 p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Favorite Service</p>
              <p className="mt-1 truncate text-xs font-extrabold text-foreground" title={customer.favorite_service || '—'}>
                {customer.favorite_service || '—'}
              </p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                {formatReportDate(customer.first_voucher_at)} → {formatReportDate(customer.last_voucher_at)}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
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

          {/* Gift Voucher History Table */}
          <div>
            <h4 className="mb-3 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <span>Gift Voucher History ({vouchers.length})</span>
            </h4>

            {vouchers.length > 0 ? (
              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/60 bg-muted/40 text-[10px] font-bold uppercase text-muted-foreground">
                    <tr>
                      <th className="p-3">Voucher #</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Channel</th>
                      <th className="p-3">Service / Branch</th>
                      <th className="p-3">Recipient</th>
                      <th className="p-3">Delivery</th>
                      <th className="p-3 text-right">Amount</th>
                      <th className="p-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {vouchers.map((v) => {
                      const b = channelBadge(v.channel);
                      const isSuccess = v.voucher_bucket === 'success';
                      return (
                        <tr key={v.voucher_id} className="hover:bg-muted/20 transition">
                          <td className="p-3 font-mono text-[11px] font-bold text-primary whitespace-nowrap">
                            {v.voucher_number || v.voucher_id.slice(0, 8)}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize',
                                isSuccess
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
                              )}
                            >
                              {v.status.replace(/_/g, ' ')}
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
                          <td className="p-3 whitespace-nowrap">
                            <span className="text-[11px] capitalize text-muted-foreground">
                              {v.delivery_mode === 'scheduled' ? 'Scheduled' : 'Instant'} · {v.gift_category}
                            </span>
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
              <div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                No voucher details available in this range. Click <strong>Sync Now</strong> to refresh data.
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
              <th className="px-2 py-2 text-right">Success</th>
              <th className="px-2 py-2 text-right">Pending</th>
              <th className="pl-2 py-2 text-right">Paid Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {items.map((it) => (
              <tr key={it.name}>
                <td className="max-w-[240px] truncate py-2.5 pr-2 font-semibold text-foreground">
                  {it.name}
                </td>
                <td className="px-2 py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                  {it.success_count}
                </td>
                <td className="px-2 py-2.5 text-right text-rose-600 dark:text-rose-400">
                  {it.pending_count}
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
