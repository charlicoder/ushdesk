'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Package, Search, RefreshCw, Download, CalendarDays, Building2,
  Loader2, AlertCircle, ChevronLeft, ChevronRight, ShoppingBag, Layers, TrendingUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { authedFetch } from '@/lib/authedFetch';
import { voucherBranchName, normalizeBranchName } from '@/lib/branches';
import { formatReportDate } from '@/lib/reportDate';

// ── Types ──────────────────────────────────────────────────────────────────────

interface OrderedItem {
  sku?: string;
  name?: string;
  name_en?: string;
  name_ar?: string;
  price?: number | string;
  total_price?: number | string;
  quantity?: number;
  currency?: string;
}

interface RawVoucher {
  id: string;
  voucher_number?: string | null;
  secret_code?: string | null;
  status: string;
  currency?: string | null;
  created_at?: string | null;
  activation_datetime?: string | null;
  scheduled_delivery_at?: string | null;
  delivery_mode?: string | null;
  branch_id?: string | null;
  branch_data?: { id?: string; name?: string; name_en?: string; branch_name?: string } | null;
  ordered_items?: OrderedItem[] | null;
  payment_through?: string | null;
  payment_provider?: string | null;
  payment_data?: {
    data?: {
      InvoiceTransactions?: Array<{ PaymentGateway?: string }>;
    };
  } | null;
  gift_from?: string | null;
  gift_to?: string | null;
}

interface ProductSaleRow {
  rowKey: string;
  voucherId: string;
  voucherNumber: string;
  activationRaw: string | null;
  activationKey: string;
  branchName: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  currency: string;
  status: string;
  through: string;
  provider: string;
}

const TZ = 'Asia/Kuwait';

const STATUS_META: Record<string, { label: string; badge: string }> = {
  active:           { label: 'Active',             badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  redeemed:         { label: 'Redeemed',           badge: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30' },
  partial_redeemed: { label: 'Partially Redeemed', badge: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30' },
  scheduled:        { label: 'Scheduled',          badge: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30' },
  expired:          { label: 'Expired',            badge: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30' },
};

// ── Helpers ────────────────────────────────────────────────────────────────────

const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? 0));
  return isNaN(n) ? 0 : n;
};
const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const kwd = (n: number): string => n.toFixed(3);
const todayKw = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });

const addDays = (iso: string, delta: number): string => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

const dateKey = (raw: string | null | undefined): string => {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s) && !/[TZ+]/.test(s.slice(10))) return s.slice(0, 10);
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T'));
  return isNaN(d.getTime()) ? s.slice(0, 10) : d.toLocaleDateString('en-CA', { timeZone: TZ });
};

const fmtDateTime = (raw: string | null | undefined): string => {
  if (!raw) return '—';
  const d = new Date(String(raw));
  return isNaN(d.getTime())
    ? String(raw)
    : d.toLocaleString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

function normalizeStatus(v: RawVoucher): string {
  const raw = String(v.status ?? '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (raw === 'partially_redeemed' || raw === 'partial_redeemed') return 'partial_redeemed';
  if (raw === 'redeemed') return 'redeemed';
  if (raw === 'pending' || raw === 'payment_pending' || raw === 'created' || raw.includes('pending')) return 'pending';
  if (raw === 'scheduled') return 'scheduled';
  if (raw === 'active') {
    if (String(v.delivery_mode ?? '').toLowerCase() === 'scheduled' && v.scheduled_delivery_at) {
      const sched = new Date(v.scheduled_delivery_at);
      if (!isNaN(sched.getTime()) && sched.getTime() > Date.now()) return 'scheduled';
    }
    return 'active';
  }
  return raw || 'unknown';
}

function normalizeThrough(raw: string | null | undefined): string {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'ushweb' || s === 'web' || s === 'online') return 'USHWEB';
  if (s === 'ushdesk' || s === 'desk') return 'USHDESK';
  if (s === 'ushspa' || s === 'spa' || s === 'app') return 'USHSPA';
  return s ? s.toUpperCase() : '—';
}

function normalizeProvider(v: RawVoucher): string {
  const raw = String(
    v.payment_provider || v.payment_data?.data?.InvoiceTransactions?.[0]?.PaymentGateway || '',
  )
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  if (raw.includes('myfatoorah') || raw === 'fatoorah' || raw === 'mf') return 'MyFatoorah';
  if (raw === 'knet_pos' || raw === 'knet_card' || raw === 'pos' || raw === 'knet_machine') return 'KNET POS';
  return raw ? raw.toUpperCase() : '—';
}

// ── Component ──────────────────────────────────────────────────────────────────

export function VoucherProductSalesTab() {
  const today = todayKw();
  const [vouchers, setVouchers] = useState<RawVoucher[]>([]);
  const [branchOptions, setBranchOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const excludeQuery = 'exclude_statuses=pending,payment_pending,created,cancelled,canceled';
      const [branchRes, firstRes] = await Promise.all([
        authedFetch('/api/v1/branches/?page_size=200').catch(() => null),
        authedFetch(`/booknpay/api/v1/vouchers/?page=1&page_size=1000&${excludeQuery}`),
      ]);

      if (branchRes && branchRes.ok) {
        const bJson = await branchRes.json().catch(() => ({}));
        const bList: any[] = Array.isArray(bJson) ? bJson : (bJson?.data ?? bJson?.results ?? []);
        const names = Array.from(
          new Set(bList.map((b) => normalizeBranchName(String(b.name ?? b.branch_name ?? ''))).filter(Boolean)),
        ).sort((a, b) => a.localeCompare(b));
        setBranchOptions(names);
      }

      if (!firstRes.ok) {
        const body = await firstRes.json().catch(() => ({}));
        throw new Error(body?.detail ?? body?.message ?? `Failed to load vouchers (${firstRes.status})`);
      }

      const firstJson = await firstRes.json().catch(() => ({}));
      const firstItems: RawVoucher[] = Array.isArray(firstJson)
        ? firstJson
        : (firstJson?.data ?? firstJson?.results ?? []);
      const totalPages = Number(firstJson?.meta?.pagination?.total_pages ?? 1) || 1;

      const allItems: RawVoucher[] = [...firstItems];
      if (totalPages > 1) {
        const restPromises: Promise<RawVoucher[]>[] = [];
        for (let p = 2; p <= Math.min(totalPages, 20); p++) {
          restPromises.push(
            authedFetch(`/booknpay/api/v1/vouchers/?page=${p}&page_size=1000&${excludeQuery}`)
              .then((r) => (r.ok ? r.json() : { data: [] }))
              .then((j) => (Array.isArray(j) ? j : (j?.data ?? j?.results ?? [])))
              .catch(() => []),
          );
        }
        const restPages = await Promise.all(restPromises);
        for (const items of restPages) allItems.push(...items);
      }

      setVouchers(allItems);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load product sales report');
      setVouchers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Expand only vouchers that have ordered_items (products) into product sale rows
  const allProductRows = useMemo<ProductSaleRow[]>(() => {
    const rows: ProductSaleRow[] = [];
    for (const v of vouchers) {
      const st = normalizeStatus(v);
      if (st === 'pending' || st === 'cancelled' || st === 'canceled') continue;

      const items = Array.isArray(v.ordered_items) ? v.ordered_items : [];
      if (items.length === 0) continue;

      const voucherNumber = String(v.voucher_number || v.secret_code || v.id.slice(0, 8)).trim();
      const activationRaw = v.activation_datetime || v.created_at || null;
      const activationKey = dateKey(activationRaw);
      const branchName = voucherBranchName(v as any);
      const through = normalizeThrough(v.payment_through);
      const provider = normalizeProvider(v);

      items.forEach((item, idx) => {
        const productName = String(item.name || item.name_en || item.name_ar || 'Gift Product').trim();
        const sku = String(item.sku || '').trim();
        const qty = Number(item.quantity ?? 1) || 1;
        const totalAmount = round3(
          item.total_price !== undefined && item.total_price !== null
            ? num(item.total_price)
            : num(item.price) * qty,
        );
        const unitPrice = qty > 0 ? round3(totalAmount / qty) : round3(num(item.price));
        const currency = String(item.currency || v.currency || 'KWD');

        rows.push({
          rowKey: `${v.id}-${idx}`,
          voucherId: v.id,
          voucherNumber,
          activationRaw,
          activationKey,
          branchName,
          productName,
          sku,
          quantity: qty,
          unitPrice,
          totalAmount,
          currency,
          status: st,
          through,
          provider,
        });
      });
    }

    rows.sort((a, b) => (b.activationKey || '').localeCompare(a.activationKey || ''));
    return rows;
  }, [vouchers]);

  const productOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of allProductRows) {
      if (r.productName) set.add(r.productName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allProductRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const brNorm = branchFilter.trim().toLowerCase();
    const prodNorm = productFilter.trim().toLowerCase();

    return allProductRows.filter((r) => {
      if (fromDate && (!r.activationKey || r.activationKey < fromDate)) return false;
      if (toDate && (!r.activationKey || r.activationKey > toDate)) return false;
      if (brNorm && r.branchName.toLowerCase() !== brNorm) return false;
      if (prodNorm && r.productName.toLowerCase() !== prodNorm) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      if (
        q &&
        !r.voucherNumber.toLowerCase().includes(q) &&
        !r.productName.toLowerCase().includes(q) &&
        !r.sku.toLowerCase().includes(q) &&
        !r.branchName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allProductRows, fromDate, toDate, branchFilter, productFilter, statusFilter, search]);

  useEffect(() => {
    setPage(1);
  }, [fromDate, toDate, branchFilter, productFilter, statusFilter, search, pageSize]);

  // KPIs & per-product aggregation
  const summary = useMemo(() => {
    let totalUnits = 0;
    let totalAmount = 0;
    const voucherIds = new Set<string>();
    const byProduct = new Map<string, { name: string; sku: string; units: number; orders: number; amount: number }>();

    for (const r of filteredRows) {
      totalUnits += r.quantity;
      totalAmount = round3(totalAmount + r.totalAmount);
      voucherIds.add(r.voucherId);

      const key = r.productName.toLowerCase();
      const cur = byProduct.get(key) ?? { name: r.productName, sku: r.sku, units: 0, orders: 0, amount: 0 };
      cur.units += r.quantity;
      cur.orders += 1;
      cur.amount = round3(cur.amount + r.totalAmount);
      if (!cur.sku && r.sku) cur.sku = r.sku;
      byProduct.set(key, cur);
    }

    const breakdown = Array.from(byProduct.values()).sort((a, b) => b.amount - a.amount || b.units - a.units);

    return {
      totalUnits,
      totalLines: filteredRows.length,
      voucherCount: voucherIds.size,
      totalAmount,
      uniqueProducts: breakdown.length,
      avgPerUnit: totalUnits > 0 ? round3(totalAmount / totalUnits) : 0,
      breakdown,
    };
  }, [filteredRows]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  const handleExportCsv = () => {
    if (filteredRows.length === 0) return;
    const headers = [
      'Activation Date',
      'Voucher Number',
      'Branch',
      'Product Name',
      'SKU',
      'Quantity',
      'Unit Price (KWD)',
      'Total Amount (KWD)',
      'Status',
      'Payment Through',
      'Payment Provider',
    ];
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      headers.map(esc).join(','),
      ...filteredRows.map((r) =>
        [
          formatReportDate(r.activationKey || r.activationRaw),
          r.voucherNumber,
          r.branchName,
          r.productName,
          r.sku || '—',
          r.quantity,
          kwd(r.unitPrice),
          kwd(r.totalAmount),
          STATUS_META[r.status]?.label ?? r.status,
          r.through,
          r.provider,
        ].map(esc).join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voucher-product-sales-${fromDate || 'all'}-to-${toDate || today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* ── Filter Bar ── */}
      <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: 'All Time', from: '', to: '' },
              { label: 'Today', from: today, to: today },
              { label: 'Last 7d', from: addDays(today, -6), to: today },
              { label: 'This Month', from: `${today.slice(0, 7)}-01`, to: today },
            ].map((p) => {
              const active = fromDate === p.from && toDate === p.to;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => { setFromDate(p.from); setToDate(p.to); }}
                  className={cn(
                    'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer',
                    active
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="h-5 w-px bg-border/60 hidden sm:block" />

          {/* Date range */}
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-xl border border-border/60 bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-xl border border-border/60 bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
            />
          </div>

          {/* Branch */}
          <div className="flex items-center gap-1.5">
            <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-xl border border-border/60 bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
            >
              <option value="">All Branches</option>
              {branchOptions.map((br) => (
                <option key={br} value={br}>{br}</option>
              ))}
            </select>
          </div>

          {/* Product */}
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className="rounded-xl border border-border/60 bg-background px-2.5 py-1.5 text-xs font-medium text-foreground max-w-[200px]"
          >
            <option value="">All Products</option>
            {productOptions.map((prod) => (
              <option key={prod} value={prod}>{prod}</option>
            ))}
          </select>

          {/* Status */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-border/60 bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="redeemed">Redeemed</option>
            <option value="partial_redeemed">Partially Redeemed</option>
            <option value="scheduled">Scheduled</option>
          </select>

          {/* Search */}
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search voucher, product, SKU..."
              className="w-full rounded-xl border border-border/60 bg-background pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border/60 bg-background px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted/50 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 transition cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm font-medium">Loading voucher product sales…</p>
        </div>
      ) : (
        <>
          {/* ── KPI Strip ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total Product Sales</span>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-primary/10 text-primary">
                  <ShoppingBag className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-xl font-extrabold text-foreground">
                {kwd(summary.totalAmount)} <span className="text-xs font-semibold text-muted-foreground">KWD</span>
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">Products revenue only (excl. services)</p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total Units Sold</span>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600">
                  <Package className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {summary.totalUnits} <span className="text-xs font-semibold text-muted-foreground">items</span>
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">{summary.voucherCount} vouchers · {summary.totalLines} lines</p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Unique Products</span>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-violet-500/10 text-violet-600">
                  <Layers className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-xl font-extrabold text-foreground">{summary.uniqueProducts}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Distinct gift products sold</p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Avg Price / Unit</span>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-amber-500/10 text-amber-600">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-xl font-extrabold text-foreground">
                {kwd(summary.avgPerUnit)} <span className="text-xs font-semibold text-muted-foreground">KWD</span>
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">Average unit selling price</p>
            </div>
          </div>

          {/* ── Product Totals Breakdown ── */}
          {summary.breakdown.length > 0 && (
            <div className="rounded-2xl border border-border/60 bg-card shadow-xs overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-border/40">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Package className="h-4 w-4 text-primary" />
                  Product Sales Summary (By Product)
                </h3>
                <span className="text-xs font-semibold text-muted-foreground">
                  {summary.uniqueProducts} products · {summary.totalUnits} total qty · {kwd(summary.totalAmount)} KWD
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-xs">
                  <thead>
                    <tr className="border-b border-border/50 bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2.5 text-left font-bold">#</th>
                      <th className="px-4 py-2.5 text-left font-bold">Product Name</th>
                      <th className="px-3 py-2.5 text-left font-bold">SKU</th>
                      <th className="px-3 py-2.5 text-right font-bold">Sale Lines</th>
                      <th className="px-3 py-2.5 text-right font-bold">Total Qty Sold</th>
                      <th className="px-4 py-2.5 text-right font-bold">Total Amount (KWD)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {summary.breakdown.map((p, idx) => (
                      <tr key={p.name} className="hover:bg-muted/20 transition">
                        <td className="px-4 py-2.5 font-mono text-muted-foreground">{idx + 1}</td>
                        <td className="px-4 py-2.5 font-bold text-foreground">{p.name}</td>
                        <td className="px-3 py-2.5 font-mono text-muted-foreground">{p.sku || '—'}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{p.orders}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">{p.units}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-extrabold text-foreground">{kwd(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border/60 bg-muted/30 font-bold text-foreground">
                      <td colSpan={3} className="px-4 py-2.5 text-left">Grand Total</td>
                      <td className="px-3 py-2.5 text-right font-mono">{summary.totalLines}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400">{summary.totalUnits}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-primary">{kwd(summary.totalAmount)} KWD</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* ── Detailed Product Sales Table ── */}
          <div className="rounded-2xl border border-border/60 bg-card shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-border/40">
              <div>
                <h3 className="text-sm font-bold text-foreground">Product Sales Detail</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Individual gift product items sold across physical vouchers
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded-lg border border-border/60 bg-background px-2 py-1 text-xs font-semibold text-foreground"
                >
                  {[25, 50, 100].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-xs">
                <thead>
                  <tr className="border-b border-border/50 bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-3 text-left font-bold">Activation Date</th>
                    <th className="px-3 py-3 text-left font-bold">Voucher #</th>
                    <th className="px-3 py-3 text-left font-bold">Branch</th>
                    <th className="px-3 py-3 text-left font-bold">Product</th>
                    <th className="px-3 py-3 text-right font-bold">Qty</th>
                    <th className="px-3 py-3 text-right font-bold">Unit Price</th>
                    <th className="px-3 py-3 text-right font-bold">Total (KWD)</th>
                    <th className="px-3 py-3 text-left font-bold">Payment</th>
                    <th className="px-4 py-3 text-center font-bold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-sm text-muted-foreground">
                        No product sales found for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((r) => {
                      const stMeta = STATUS_META[r.status] ?? {
                        label: r.status,
                        badge: 'bg-muted text-muted-foreground border-border/60',
                      };
                      return (
                        <tr key={r.rowKey} className="hover:bg-muted/20 transition">
                          <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                            {fmtDateTime(r.activationRaw)}
                          </td>
                          <td className="px-3 py-3 font-mono font-bold text-foreground whitespace-nowrap">
                            {r.voucherNumber}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">{r.branchName}</td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-foreground">{r.productName}</p>
                            {r.sku && <p className="text-[10px] font-mono text-muted-foreground">SKU: {r.sku}</p>}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-foreground">{r.quantity}</td>
                          <td className="px-3 py-3 text-right font-mono text-muted-foreground">{kwd(r.unitPrice)}</td>
                          <td className="px-3 py-3 text-right font-mono font-extrabold text-foreground">{kwd(r.totalAmount)}</td>
                          <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">
                            {r.through} · {r.provider}
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <span className={cn('inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold', stMeta.badge)}>
                              {stMeta.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {filteredRows.length > 0 && (
              <div className="flex items-center justify-between border-t border-border/40 px-5 py-3 text-xs text-muted-foreground">
                <span>
                  Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filteredRows.length)} of {filteredRows.length} product sales
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-border/60 p-1.5 hover:bg-muted disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-2 font-mono font-semibold text-foreground">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-border/60 p-1.5 hover:bg-muted disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
