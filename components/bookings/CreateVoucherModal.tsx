'use client';

/**
 * CreateVoucherModal — v4
 * Brand theme: #543c30 (deep espresso), #dbcdc2 / #daccc1 (warm linen/blush)
 *
 * Flow:
 *  Step 1: Choose Gift Category (GET /uauth/api/v1/gifts/categories/)
 *  Step 2 (if PHYSICAL): Choose Product (GET /uauth/api/v1/products/)
 *  Step 2/3: Choose Service, Branch, Room/Arrangement, Addons, Extra Time
 *  Step 3/4: Recipient Details (Name, Phone, optional message) → "Make Payment"
 *  Payment Popup: Select Payment Provider (MyFatoorah, PaymentLink, Deema, KNET Card, Other)
 *                 → POST /booknpay/api/v1/vouchers/
 */

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAppSelector } from '@/store/hooks';
import { DiscountControl } from '@/components/bookings/DiscountControl';
import { BookingErrorAlertModal } from '@/components/bookings/BookingErrorAlertModal';
import { validateDiscountInput } from '@/lib/discount';
import {
  X, Search, Loader2, ChevronDown, Check, Gift,
  MapPin, Scissors, Package, Timer, User, MessageSquare,
  Sparkles, ChevronRight, ChevronLeft, AlertCircle,
  CreditCard, Calendar, Hash, Banknote, ArrowRight,
  CheckCircle2, ShoppingBag, Phone, FileText, DollarSign, Clock,
  Home, Store,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { authedFetch } from '@/lib/authedFetch';
import { usePermissions } from '@/hooks/use-permissions';
import { CreateCustomerModal, COUNTRY_CODES, type CreatedCustomer } from './CreateCustomerModal';
import { MakePaymentModal } from './MakePaymentModal';
import { MultiSelectDrop } from './MultiSelectDrop';
import { sanitizeLocalPhone, isValidLocalPhone, phoneErrorMessage, KUWAIT_CODE } from '@/lib/phone';

// ── Brand palette ──────────────────────────────────────────────────────────────
const B = {
  espresso:   '#543c30',
  espressoLt: '#6b4f41',
  linen:      '#dbcdc2',
  blush:      '#daccc1',
  lineMuted:  '#e8ddd7',
  bg:         '#faf7f5',
  cardBg:     '#ffffff',
  textMain:   '#2c1a12',
  textMuted:  '#8a6f63',
  pillBg:     '#f2ede9',
  success:    '#2e7d5e',
  successBg:  '#edf7f3',
  errorBg:    '#fff0f0',
  errorBorder:'#f5c6c6',
} as const;

// ── Types ──────────────────────────────────────────────────────────────────────

export interface GiftCategory {
  id: string;
  code: 'DIGITAL' | 'PHYSICAL' | string;
  title: string;
  description: string;
  image: string;
  display_order: number;
  is_active: boolean;
}

export interface ProductItem {
  id: string;
  name: string;
  category?: string;
  price: number | string;
  currency?: string;
  stock?: number | null;
  image?: string | null;
  description?: string | null;
  sku?: string | null;
  is_gift_eligible?: boolean;
}

interface SlimService {
  id: string;
  name: string;
  base_price?: string;
  price?: string;
  duration_minutes?: number;
  currency?: string;
  category?: string;
  image?: string | null;
  image1?: string | null;
  is_packaged_services?: boolean | string | number;
  is_packaged?: boolean | string | number;
  extra_minutes?: number | string | null;
  price_for_extra_minutes?: number | string | null;
  branches?: Branch[];
  is_home_service_eligible?: boolean;
  home_service_price?: string | number | null;
  home_price_for_extra_minutes?: string | number | null;
}

interface AddonItem {
  id: string;
  name: string;
  price: string;
  currency: string;
  duration_minutes: number;
  description?: string;
  is_available_for_home_service?: boolean;
}

interface Arrangement {
  id: string;
  arrangement_name: string;
  arrangement_type?: string;
  name?: string;
  name_en?: string;
  sort_order?: number | null;
  image?: string | null;
  arrangement_price?: string | number | null;
  price?: string | number | null;
  currency?: string;
  capacity?: number | null;
  addons?: AddonItem[];
  extra_time_options?: number[];
  extra_time_price?: string | number | null;
  price_per_extra_minute?: string | number | null;
  extra_time_price_per_minute?: string | number | null;
}

interface Branch {
  id: string;
  branch_id?: string;
  name: string;
  branch_name?: string;
  city?: string;
  address?: string;
  image1?: string | null;
  service_arrangements?: Arrangement[];
  is_home_service?: boolean;
}

interface ServiceFullDetail {
  id: string;
  name: string;
  base_price?: string;
  price?: string;
  duration_minutes?: number;
  currency?: string;
  category?: string;
  image?: string | null;
  image1?: string | null;
  branches?: Branch[];
  service_arrangements?: Arrangement[];
  is_packaged_services?: boolean | string | number;
  is_packaged?: boolean | string | number;
  extra_minutes?: number | string | null;
  price_for_extra_minutes?: number | string | null;
  is_home_service_eligible?: boolean;
  home_service_price?: string | number | null;
  home_price_for_extra_minutes?: string | number | null;
  addons?: AddonItem[];
}

interface Customer {
  id: string;
  name?: string;
  customer_name?: string;
  first_name?: string;
  last_name?: string;
  phone_number?: string;
  phone?: string;
  email?: string;
  avatar?: string | null;
}

export interface PaymentProviderConfig {
  id: string;
  name: string;
  description: string;
  tag: string;
  tagColor: string;
  borderColor: string;
  checkColor: string;
}

export const PAYMENT_PROVIDERS: PaymentProviderConfig[] = [
  {
    id: 'MyFatoorah',
    name: 'MyFatoorah',
    description: 'KNET / Visa / Master',
    tag: 'Gateway',
    tagColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    borderColor: 'border-emerald-500 ring-2 ring-emerald-500/20',
    checkColor: 'text-emerald-500',
  },
  {
    id: 'PaymentLink',
    name: 'MyFatoorah PaymentLink',
    description: 'MyFatoorah link via WhatsApp / SMS',
    tag: 'Direct Link',
    tagColor: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    borderColor: 'border-blue-500 ring-2 ring-blue-500/20',
    checkColor: 'text-blue-500',
  },
  {
    id: 'Deema',
    name: 'Deema',
    description: 'BNPL payment split',
    tag: 'Installments',
    tagColor: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    borderColor: 'border-amber-500 ring-2 ring-amber-500/20',
    checkColor: 'text-amber-500',
  },
  {
    id: 'KNET Card',
    name: 'KNET Card',
    description: 'In-branch card machine',
    tag: 'POS Terminal',
    tagColor: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
    borderColor: 'border-violet-500 ring-2 ring-violet-500/20',
    checkColor: 'text-violet-500',
  },
  {
    id: 'Boubyan Link',
    name: 'Boubyan Link',
    description: 'Pay via Boubyan Link & enter reference number',
    tag: 'Boubyan Link',
    tagColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    borderColor: 'border-slate-500 ring-2 ring-slate-500/20',
    checkColor: 'text-slate-500',
  },
];

interface Props {
  token: string;
  onClose: () => void;
  onSuccess?: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function getArrangementSortOrder(a: unknown): number {
  if (!a || typeof a !== 'object') return 9999;
  const raw = a as Record<string, unknown>;
  const val = raw.sort_order ?? raw.order ?? raw.display_order ?? raw.arrangement_order;
  if (val !== undefined && val !== null && val !== '') {
    const num = Number(val);
    if (!isNaN(num)) return num;
  }
  return 9999;
}

function getArrangementLabel(a: Arrangement | null | undefined): string {
  if (!a) return 'Room';
  const raw = a as unknown as Record<string, unknown>;
  return String(a.arrangement_name ?? raw.name ?? raw.title ?? 'Room');
}

function getBranchArrangementsForDetail(
  detail: ServiceFullDetail | null | undefined,
  selectedBranch: Branch | null | undefined
): Arrangement[] {
  if (!detail || !selectedBranch || isHomeServiceBranch(selectedBranch)) return [];
  const bId = String(selectedBranch.id ?? selectedBranch.branch_id ?? '').trim().toLowerCase();
  if (!bId) return [];

  const matchB = (detail.branches ?? []).find(
    (b) => String(b.id ?? b.branch_id ?? '').trim().toLowerCase() === bId
  );
  if (matchB?.service_arrangements?.length) {
    return matchB.service_arrangements;
  }
  if (selectedBranch.service_arrangements?.length) {
    return selectedBranch.service_arrangements;
  }
  return (detail.service_arrangements ?? []).filter((a: Arrangement) => {
    const raw = a as unknown as Record<string, unknown>;
    const aBid = String(raw.branch_id ?? '').trim().toLowerCase();
    return !aBid || aBid === bId;
  });
}

function groupAndSortArrangements(arrs: Arrangement[]): { key: string; list: Arrangement[] }[] {
  const m = new Map<string, Arrangement[]>();
  const sortedArrs = [...arrs].sort((a, b) => {
    const orderA = getArrangementSortOrder(a);
    const orderB = getArrangementSortOrder(b);
    if (orderA !== orderB) return orderA - orderB;
    return getArrangementLabel(a).localeCompare(getArrangementLabel(b), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  });

  sortedArrs.forEach((a) => {
    const raw = a as unknown as Record<string, unknown>;
    const k =
      String(a.arrangement_type ?? raw.type ?? '')
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_') || `id:${a.id}`;
    m.set(k, [...(m.get(k) ?? []), a]);
  });

  return Array.from(m.entries())
    .map(([key, list]) => ({ key, list }))
    .sort((gA, gB) => {
      const orderA = Math.min(...gA.list.map(getArrangementSortOrder));
      const orderB = Math.min(...gB.list.map(getArrangementSortOrder));
      if (orderA !== orderB) return orderA - orderB;
      const nameA =
        gA.list.length > 1
          ? gA.key.startsWith('id:')
            ? getArrangementLabel(gA.list[0])
            : gA.key.replace(/_/g, ' ')
          : getArrangementLabel(gA.list[0]);
      const nameB =
        gB.list.length > 1
          ? gB.key.startsWith('id:')
            ? getArrangementLabel(gB.list[0])
            : gB.key.replace(/_/g, ' ')
          : getArrangementLabel(gB.list[0]);
      return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: 'base' });
    });
}

function customerLabel(c: Customer): string {
  if (c.name) return c.name;
  if (c.customer_name) return c.customer_name;
  const fl = [c.first_name, c.last_name].filter(Boolean).join(' ');
  return fl || c.phone_number || c.phone || c.id;
}

function customerPhone(c: Customer): string {
  return c.phone_number ?? c.phone ?? '';
}

function fmtPrice(val: string | number | null | undefined, currency = 'KWD'): string {
  const n = parseFloat(String(val ?? 0));
  return `${isNaN(n) ? '0.000' : n.toFixed(3)} ${currency}`;
}

function isHomeServiceBranch(b: { id?: string; branch_id?: string; name?: string; branch_name?: string; is_home_service?: boolean } | null | undefined): boolean {
  if (!b) return false;
  if (b.is_home_service) return true;
  const rawName = String(b.name ?? b.branch_name ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  const rawId = String(b.id ?? b.branch_id ?? '').trim().toLowerCase();
  return (
    rawName === 'home service' ||
    rawName === 'home' ||
    rawId === 'home_service' ||
    rawId === 'home' ||
    rawId === '1896a1ca-66bc-4f06-9a0d-cef30fa8293c'
  );
}

const GIFT_TEMPLATES = ['Classic Gold', 'Elegant Rose', 'Midnight Blue', 'Floral Bliss', 'Luxury Black', 'Spring Breeze'];

const ARR_FALLBACKS = [
  'linear-gradient(135deg,#daccc1 0%,#c4a99c 100%)',
  'linear-gradient(135deg,#d4c4b8 0%,#b89d8e 100%)',
  'linear-gradient(135deg,#e2d7d0 0%,#cbb9af 100%)',
  'linear-gradient(135deg,#c9b8ae 0%,#a8897c 100%)',
];

// ── Searchable Dropdown ────────────────────────────────────────────────────────

function SearchableDropdown<T>({
  items,
  value,
  onSelect,
  labelFn,
  sublabelFn,
  imageFn,
  placeholder,
  loading,
  disabled,
}: {
  items: T[];
  value: T | null;
  onSelect: (item: T) => void;
  labelFn: (item: T) => string;
  sublabelFn?: (item: T) => string | undefined;
  imageFn?: (item: T) => string | null | undefined;
  placeholder?: string;
  loading?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const filtered = items.filter((i) => labelFn(i).toLowerCase().includes(search.toLowerCase()));

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-sm transition focus:outline-none min-h-[46px]"
        style={{
          borderColor: open ? B.espresso : B.linen,
          background: B.cardBg,
          color: value ? B.textMain : B.textMuted,
          boxShadow: open ? `0 0 0 3px ${B.blush}` : undefined,
          opacity: disabled || loading ? 0.5 : 1,
          cursor: disabled || loading ? 'not-allowed' : 'pointer',
        }}
      >
        <div className="flex-1 min-w-0 flex items-center gap-3 text-left">
          {value && imageFn && (
            (() => {
              const img = imageFn(value);
              return img ? (
                <img
                  src={img}
                  alt={labelFn(value)}
                  className="h-8 w-8 rounded-lg object-cover shrink-0 border"
                  style={{ borderColor: B.linen }}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              ) : (
                <div
                  className="h-8 w-8 rounded-lg grid place-items-center shrink-0 border"
                  style={{ borderColor: B.linen, background: B.blush, color: B.espresso }}
                >
                  <Scissors className="h-4 w-4" />
                </div>
              );
            })()
          )}
          <div className="flex-1 min-w-0">
            <span className="block truncate text-sm font-semibold">
              {loading ? 'Loading…' : value ? labelFn(value) : placeholder ?? 'Select…'}
            </span>
            {value && sublabelFn && sublabelFn(value) && (
              <span className="block truncate text-[11px]" style={{ color: B.textMuted }}>
                {sublabelFn(value)}
              </span>
            )}
          </div>
        </div>
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" style={{ color: B.textMuted }} />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0" style={{ color: B.textMuted }} />
        )}
      </button>

      {open && (
        <div
          className="absolute top-full left-0 right-0 mt-1.5 z-50 rounded-2xl border shadow-2xl overflow-hidden"
          style={{ borderColor: B.linen, background: B.cardBg }}
        >
          <div className="p-2 border-b" style={{ borderColor: B.lineMuted }}>
            <div className="flex items-center gap-2 rounded-lg px-2.5 py-1.5" style={{ background: B.bg }}>
              <Search className="h-3.5 w-3.5 shrink-0" style={{ color: B.textMuted }} />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search…"
                className="flex-1 bg-transparent text-sm outline-none"
                style={{ color: B.textMain }}
              />
            </div>
          </div>
          <ul className="max-h-64 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-4 py-3 text-sm text-center" style={{ color: B.textMuted }}>
                No results
              </li>
            ) : (
              filtered.map((item, i) => {
                const label = labelFn(item);
                const active = value ? labelFn(value) === label : false;
                const img = imageFn ? imageFn(item) : null;
                const sub = sublabelFn ? sublabelFn(item) : undefined;
                return (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item);
                        setOpen(false);
                        setSearch('');
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-sm flex items-center gap-3 transition cursor-pointer"
                      style={{
                        background: active ? B.blush : undefined,
                        color: active ? B.espresso : B.textMain,
                      }}
                      onMouseEnter={(e) => {
                        if (!active) (e.currentTarget as HTMLButtonElement).style.background = B.bg;
                      }}
                      onMouseLeave={(e) => {
                        if (!active) (e.currentTarget as HTMLButtonElement).style.background = '';
                      }}
                    >
                      {active ? (
                        <Check className="h-4 w-4 shrink-0" style={{ color: B.espresso }} />
                      ) : (
                        <div className="w-4 shrink-0" />
                      )}
                      {imageFn && (
                        img ? (
                          <div
                            className="h-10 w-10 rounded-lg overflow-hidden shrink-0 border bg-muted/20"
                            style={{ borderColor: B.linen }}
                          >
                            <img
                              src={img}
                              alt={label}
                              className="h-full w-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          </div>
                        ) : (
                          <div
                            className="h-10 w-10 rounded-lg grid place-items-center shrink-0 border"
                            style={{ borderColor: B.linen, background: B.blush, color: B.espresso }}
                          >
                            <Scissors className="h-4 w-4" />
                          </div>
                        )
                      )}
                      <div className="flex-1 min-w-0">
                        <p
                          className="truncate text-sm leading-snug"
                          style={{
                            color: active ? B.espresso : B.textMain,
                            fontWeight: active ? 700 : 500,
                          }}
                        >
                          {label}
                        </p>
                        {sub && (
                          <p className="truncate text-xs mt-0.5" style={{ color: B.textMuted }}>
                            {sub}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Arrangement Card ──────────────────────────────────────────────────────────

function ArrangementCard({
  arr,
  active,
  onSelect,
  index,
}: {
  arr: Arrangement;
  active: boolean;
  onSelect: () => void;
  index: number;
}) {
  const fallback = ARR_FALLBACKS[index % ARR_FALLBACKS.length];
  const currency = arr.currency ?? 'KWD';
  const rawArr = arr as unknown as Record<string, unknown>;
  const name = (arr.arrangement_name ?? rawArr.name ?? rawArr.title ?? 'Room') as string;
  const priceRaw = arr.arrangement_price ?? arr.price ?? rawArr.base_price ?? rawArr.amount ?? rawArr.cost;
  const priceNum = parseFloat(String(priceRaw ?? ''));
  const hasPrice = priceRaw != null && priceRaw !== '' && !isNaN(priceNum) && priceNum > 0;
  const arrType = (arr.arrangement_type ?? rawArr.arrangement_type ?? rawArr.type) as string | undefined;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="relative shrink-0 rounded-2xl overflow-hidden transition-all duration-200 active:scale-[0.97] focus:outline-none cursor-pointer"
      style={{
        width: 160,
        height: 210,
        border: `3px solid ${active ? B.espresso : 'transparent'}`,
        boxShadow: active ? `0 0 0 1px ${B.espresso}, 0 6px 24px 0 ${B.espresso}40` : '0 2px 8px 0 rgba(0,0,0,0.13)',
        flexShrink: 0,
      }}
    >
      <div className="absolute inset-0">
        {arr.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={arr.image} alt={name} className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full" style={{ background: fallback }} />
        )}
      </div>

      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.30) 55%, transparent 100%)',
        }}
      />

      {hasPrice && (
        <div
          className="absolute top-2.5 right-2.5 rounded-xl px-2 py-1 leading-none"
          style={{
            background: B.espresso,
            color: B.linen,
            fontSize: 11,
            fontWeight: 800,
            boxShadow: '0 2px 10px rgba(0,0,0,0.45)',
          }}
        >
          {fmtPrice(priceNum, currency)}
        </div>
      )}

      {active && (
        <div
          className="absolute top-2.5 left-2.5 h-6 w-6 rounded-full grid place-items-center"
          style={{ background: B.espresso, boxShadow: `0 2px 8px ${B.espresso}70` }}
        >
          <Check className="h-3.5 w-3.5 text-white" />
        </div>
      )}

      <div className="absolute bottom-0 left-0 right-0 px-3 pb-3 pt-8 text-left">
        <p
          className="text-[13px] font-extrabold leading-tight text-white mb-2"
          style={{ textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}
        >
          {name.length > 17 ? name.slice(0, 16) + '…' : name}
        </p>

        <div className="flex items-center gap-1 flex-wrap">
          {arrType && (
            <span
              className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
              style={{ background: 'rgba(255,255,255,0.20)', backdropFilter: 'blur(4px)', color: '#fff' }}
            >
              {arrType.replace(/_/g, ' ')}
            </span>
          )}
          {arr.capacity != null && (
            <span
              className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
              style={{ background: 'rgba(255,255,255,0.20)', backdropFilter: 'blur(4px)', color: '#fff' }}
            >
              Cap {arr.capacity}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

// ── Customer Avatar ──────────────────────────────────────────────────────────

function CustomerAvatar({ customer, size = 32 }: { customer: Customer; size?: number }) {
  const [imgErr, setImgErr] = useState(false);
  const rawCustomer = customer as unknown as Record<string, unknown>;
  const avatarSrc =
    typeof customer.avatar === 'string' && customer.avatar.trim()
      ? customer.avatar.trim()
      : typeof rawCustomer.avatar_url === 'string' && rawCustomer.avatar_url.trim()
      ? rawCustomer.avatar_url.trim()
      : typeof rawCustomer.photo === 'string' && rawCustomer.photo.trim()
      ? rawCustomer.photo.trim()
      : typeof rawCustomer.profile_image === 'string' && rawCustomer.profile_image.trim()
      ? rawCustomer.profile_image.trim()
      : null;

  const iconSize = Math.max(13, Math.round(size * 0.52));

  if (avatarSrc && !imgErr) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarSrc}
        alt={customerLabel(customer)}
        onError={() => setImgErr(true)}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          border: `1.5px solid ${B.linen}`,
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: B.pillBg,
        color: B.espresso,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        border: `1.5px solid ${B.linen}`,
      }}
    >
      <User style={{ width: iconSize, height: iconSize }} />
    </div>
  );
}

// ── Customer Picker ─────────────────────────────────────────────────────────────

function CustomerPicker({
  label,
  value,
  onSelect,
  onClear,
  excludeId,
  onCreateNew,
  authHeader,
  injectedCustomer,
}: {
  label: string;
  value: Customer | null;
  onSelect: (c: Customer) => void;
  onClear?: () => void;
  excludeId?: string;
  onCreateNew?: () => void;
  authHeader: string;
  injectedCustomer?: Customer | null;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searching, setSearching] = useState(false);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const doSearch = useCallback(
    async (q: string) => {
      setSearching(true);
      try {
        const qs = new URLSearchParams({ page_size: '30' });
        if (q.trim()) qs.set('search', q.trim());
        const res = await authedFetch(`/api/v1/customers/?${qs.toString()}`, {
          headers: { Authorization: authHeader, Accept: 'application/json' },
        });
        const data = await res.json().catch(() => ({}));
        const rawList: Record<string, unknown>[] = Array.isArray(data) ? data : data.results ?? data.data ?? [];
        const norm: Customer[] = rawList.map((r) => {
          const fn = String(r.first_name ?? '');
          const ln = String(r.last_name ?? '');
          const combined = [fn, ln].filter(Boolean).join(' ');
          const name = String(r.customer_name ?? r.name ?? combined ?? '');
          return {
            id: String(r.id ?? r.customer_id ?? ''),
            name,
            customer_name: name,
            first_name: fn,
            last_name: ln,
            phone_number: (r.phone_number ?? r.phone ?? '') as string,
            phone: (r.phone_number ?? r.phone ?? '') as string,
            email: (r.email ?? '') as string,
            avatar: (r.avatar ?? r.photo ?? null) as string | null,
          };
        });
        setCustomers(norm);
      } catch {
        setCustomers([]);
      } finally {
        setSearching(false);
      }
    },
    [authHeader]
  );

  useEffect(() => {
    if (open) doSearch('');
  }, [open, doSearch]);

  const handleSearchChange = (q: string) => {
    setSearch(q);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => doSearch(q), 280);
  };

  const items = useMemo(() => {
    let list = customers;
    if (injectedCustomer && !list.some((c) => c.id === injectedCustomer.id)) {
      list = [injectedCustomer, ...list];
    }
    if (value && !list.some((c) => c.id === value.id)) {
      list = [value, ...list];
    }
    if (excludeId) list = list.filter((c) => c.id !== excludeId);
    return list;
  }, [customers, injectedCustomer, value, excludeId]);

  return (
    <div ref={ref} className="relative">
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[11px] font-bold uppercase tracking-wider" style={{ color: B.textMuted }}>
          {label}
        </label>
        {onCreateNew && (
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1 text-[11px] font-bold hover:underline"
            style={{ color: B.espresso }}
          >
            + New Customer
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 rounded-xl border p-2.5 text-left transition"
        style={{
          borderColor: open ? B.espresso : B.linen,
          background: B.cardBg,
          boxShadow: open ? `0 0 0 3px ${B.blush}` : undefined,
        }}
      >
        {value ? (
          <>
            <CustomerAvatar customer={value} size={32} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold truncate" style={{ color: B.textMain }}>
                {customerLabel(value)}
              </p>
              {customerPhone(value) && (
                <p className="text-[10px] text-muted-foreground">{customerPhone(value)}</p>
              )}
            </div>
            {onClear && (
              <span
                role="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
                className="p-1 hover:bg-black/10 rounded-full transition"
                title="Clear selection"
              >
                <X className="h-3.5 w-3.5 text-muted-foreground" />
              </span>
            )}
          </>
        ) : (
          <span className="text-xs text-muted-foreground flex-1">Search / select customer…</span>
        )}
        <ChevronDown className="h-4 w-4 shrink-0" style={{ color: B.textMuted }} />
      </button>

      {open && (
        <div
          className="absolute top-full left-0 right-0 mt-1.5 z-50 rounded-2xl border shadow-2xl overflow-hidden"
          style={{ borderColor: B.linen, background: B.cardBg }}
        >
          <div className="p-2 border-b" style={{ borderColor: B.lineMuted }}>
            <div className="flex items-center gap-2 rounded-lg px-2.5 py-1.5" style={{ background: B.bg }}>
              <Search className="h-3.5 w-3.5 shrink-0" style={{ color: B.textMuted }} />
              <input
                autoFocus
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search by name or phone…"
                className="flex-1 bg-transparent text-sm outline-none"
                style={{ color: B.textMain }}
              />
              {searching && <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: B.textMuted }} />}
            </div>
          </div>

          <ul className="max-h-60 overflow-y-auto py-1">
            {items.length === 0 ? (
              <li className="px-4 py-3 text-xs text-center text-muted-foreground">
                {searching ? 'Searching…' : 'No customers found'}
              </li>
            ) : (
              items.map((c) => {
                const active = value?.id === c.id;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(c);
                        setOpen(false);
                        setSearch('');
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 text-left transition hover:bg-muted/40 cursor-pointer"
                      style={{ background: active ? B.blush : undefined }}
                    >
                      <CustomerAvatar customer={c} size={30} />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate" style={{ color: B.textMain }}>
                          {customerLabel(c)}
                        </p>
                        {customerPhone(c) && (
                          <p className="text-[10px] text-muted-foreground truncate">{customerPhone(c)}</p>
                        )}
                      </div>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: B.espresso }} />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Addon Checkbox ─────────────────────────────────────────────────────────────

function AddonCheckbox({
  addon,
  checked,
  onChange,
  currency,
}: {
  addon: AddonItem;
  checked: boolean;
  onChange: (v: boolean) => void;
  currency: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-all text-left w-full select-none"
      style={{
        borderColor: checked ? B.espresso : B.lineMuted,
        background: checked ? B.blush : B.cardBg,
      }}
    >
      <div
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-2 grid place-items-center transition"
        style={{
          background: checked ? B.espresso : B.cardBg,
          borderColor: checked ? B.espresso : B.linen,
        }}
      >
        {checked && <Check className="h-2.5 w-2.5 text-white" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold leading-tight" style={{ color: B.textMain }}>
          {addon.name}
        </p>
        {addon.description && (
          <p className="text-[10px] mt-0.5 leading-snug line-clamp-3" style={{ color: B.textMuted }}>
            {addon.description}
          </p>
        )}
        <div className="mt-1 flex items-center gap-2">
          {addon.duration_minutes > 0 && (
            <span className="inline-flex items-center gap-1 text-[10px]" style={{ color: B.textMuted }}>
              <Timer className="h-2.5 w-2.5" />
              {addon.duration_minutes} min
            </span>
          )}
          <span className="text-[10px] font-bold" style={{ color: B.espresso }}>
            +{fmtPrice(addon.price, addon.currency ?? currency)}
          </span>
        </div>
      </div>
    </button>
  );
}

// ── Step Bar ───────────────────────────────────────────────────────────────────

function StepBar({
  step,
  isPhysical,
}: {
  step: number;
  isPhysical: boolean;
}) {
  const steps = isPhysical
    ? [
        { n: 1, label: 'Gift Category' },
        { n: 2, label: 'Choose Product' },
        { n: 3, label: 'Choose Branch' },
        { n: 4, label: 'Service & Details' },
        { n: 5, label: 'Recipients' },
      ]
    : [
        { n: 1, label: 'Gift Category' },
        { n: 2, label: 'Choose Branch' },
        { n: 3, label: 'Service & Details' },
        { n: 4, label: 'Recipients' },
      ];

  return (
    <div
      className="flex items-center shrink-0 px-6 py-3 border-b"
      style={{ borderColor: B.lineMuted, background: B.bg }}
    >
      {steps.map((s, idx) => (
        <React.Fragment key={s.n}>
          {idx > 0 && (
            <div
              className="flex-1 h-px mx-3 transition-colors"
              style={{ background: step >= s.n ? B.espresso : B.linen }}
            />
          )}
          <div className="flex items-center gap-2">
            <div
              className="h-7 w-7 rounded-full grid place-items-center text-xs font-extrabold transition-all"
              style={{
                background: step >= s.n ? B.espresso : B.linen,
                color: step >= s.n ? '#fff' : B.textMuted,
                boxShadow: step >= s.n ? `0 2px 8px ${B.espresso}40` : undefined,
              }}
            >
              {step > s.n ? <Check className="h-3.5 w-3.5" /> : s.n}
            </div>
            <span
              className="text-[11px] font-bold hidden sm:block"
              style={{ color: step >= s.n ? B.espresso : B.textMuted }}
            >
              {s.label}
            </span>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}

// ── Section Label ─────────────────────────────────────────────────────────────

function SectionLabel({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex items-center gap-1.5 mb-2">
      <Icon className="h-3.5 w-3.5" style={{ color: B.espresso }} />
      <span className="text-[11px] font-extrabold uppercase tracking-widest" style={{ color: B.espresso }}>
        {label}
      </span>
    </div>
  );
}

// Feature flag: set to `true` to re-enable Home Service in Choose Branch
const SHOW_HOME_SERVICE_BRANCH = false;

// ── Main Modal ─────────────────────────────────────────────────────────────────

export function CreateVoucherModal({ token, onClose, onSuccess }: Props) {
  const authHeader = `Bearer ${token}`;
  const currentUser = useAppSelector((s) => s.auth.user);
  const roleInfo = useAppSelector((s) => s.auth.roleInfo);
  const { canApplyVoucherDiscount: allowDiscount } = usePermissions();
  const [discount, setDiscount] = useState<string>('');
  const [discountRequestedBy, setDiscountRequestedBy] = useState<string>('');

  // ── Categories State (Step 1) ──
  const [categories, setCategories] = useState<GiftCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<GiftCategory | null>(null);

  const isPhysical = selectedCategory?.code?.toUpperCase() === 'PHYSICAL';

  // Current logical step number:
  // If Physical: Step 1 = Category, Step 2 = Product, Step 3 = Branch, Step 4 = Service, Step 5 = Recipient
  // If Digital:  Step 1 = Category, Step 2 = Branch, Step 3 = Service, Step 4 = Recipient
  const [step, setStep] = useState<number>(1);
  const productStepNumber = 2; // only used if isPhysical
  const branchStepNumber = isPhysical ? 3 : 2;
  const serviceStepNumber = isPhysical ? 4 : 3;
  const recipientStepNumber = isPhysical ? 5 : 4;

  // ── Products State (Step 2 if Physical) ──
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);

  // ── Branches State (Active Branches List) ──
  const [allBranches, setAllBranches] = useState<Branch[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [branchesError, setBranchesError] = useState<string | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);

  // ── Service & Arrangement State ──
  const [services, setServices] = useState<SlimService[]>([]);
  const [servicesLoading, setServicesLoading] = useState(false);
  const [selectedService, setSelectedService] = useState<SlimService | null>(null);
  const [fullDetail, setFullDetail] = useState<ServiceFullDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedArrangt, setSelectedArrangt] = useState<Arrangement | null>(null);
  const [selectedAddons, setSelectedAddons] = useState<AddonItem[]>([]);
  const [extraTime, setExtraTime] = useState<number>(0);

  // ── Additional gifted services (multi-service vouchers) ──
  // `selectedService` stays the primary (first) service; these are the services after it,
  // each with its own add-ons and extra time.
  const [extraServices, setExtraServices] = useState<SlimService[]>([]);
  const [extraDetails, setExtraDetails] = useState<Record<string, ServiceFullDetail>>({});
  const [extraSel, setExtraSel] = useState<
    Record<string, { addons: AddonItem[]; extraTime: number; arrangement: Arrangement | null }>
  >({});
  const [extraLoading, setExtraLoading] = useState<Record<string, boolean>>({});
  const [serviceSearch, setServiceSearch] = useState('');

  const isServiceCompatibleWithBranch = useCallback((svc: SlimService, br: Branch | null): boolean => {
    if (!br) return true;
    const brId = String(br.id || br.branch_id || '').trim().toLowerCase();
    if (!brId) return true;

    if (isHomeServiceBranch(br)) {
      if (svc.is_home_service_eligible) return true;
      if (Array.isArray(svc.branches) && svc.branches.some((b) => {
        const bId = String((typeof b === 'object' && b !== null ? (b.branch_id || b.id) : b) || '').trim().toLowerCase();
        return bId === brId || isHomeServiceBranch(b);
      })) {
        return true;
      }
      return false;
    }

    // A service MUST explicitly belong to the chosen branch.
    // If branches is missing, empty, or doesn't match the branch ID, exclude it.
    if (!Array.isArray(svc.branches) || svc.branches.length === 0) return false;
    return svc.branches.some((b) => {
      const bId = String((typeof b === 'object' && b !== null ? (b.branch_id || b.id) : b) || '').trim().toLowerCase();
      return bId === brId;
    });
  }, []);

  // ── Recipient & Sender State ──
  const [recipientName, setRecipientName] = useState('');
  const [recipientCountryCode, setRecipientCountryCode] = useState('+965');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderCountryCode, setSenderCountryCode] = useState('+965');
  const [senderPhone, setSenderPhone] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [giftMessage, setGiftMessage] = useState('');
  const [giftTemplate, setGiftTemplate] = useState(GIFT_TEMPLATES[0]);
  const [deliveryMode, setDeliveryMode] = useState<'on_activation' | 'scheduled'>('on_activation');
  const [scheduledDeliveryDate, setScheduledDeliveryDate] = useState('');
  const [scheduledDeliveryTime, setScheduledDeliveryTime] = useState('12:00');

  const [injectedCustomer, setInjectedCustomer] = useState<Customer | null>(null);
  const [sender, setSender] = useState<Customer | null>(null);
  const [recipient, setRecipient] = useState<Customer | null>(null);
  const [showCreateCustomer, setShowCreateCustomer] = useState(false);
  const [createForRole, setCreateForRole] = useState<'sender' | 'recipient'>('sender');

  // ── Payment Provider & Link State ──
  const [showMakePaymentModal, setShowMakePaymentModal] = useState(false);
  const [createdVoucher, setCreatedVoucher] = useState<{ id: string; voucher_number?: string | null } | null>(null);
  const [paymentSubmitLoading, setPaymentSubmitLoading] = useState(false);
  const [paymentSubmitError, setPaymentSubmitError] = useState<string | null>(null);

  // Close on Escape
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showMakePaymentModal) {
          setShowMakePaymentModal(false);
          if (createdVoucher) {
            onSuccess?.();
            onClose();
          }
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose, showMakePaymentModal, createdVoucher, onSuccess]);

  // ── 1. Fetch Categories ──
  useEffect(() => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    authedFetch('/uauth/api/v1/gifts/categories/', {
      headers: { Authorization: authHeader, Accept: 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json().catch(() => ({}));
        let list: GiftCategory[] = [];
        if (Array.isArray(data)) list = data;
        else if (Array.isArray(data.data)) list = data.data;
        else if (Array.isArray(data.results)) list = data.results;

        list = list.filter((c) => c.is_active !== false).sort((a, b) => a.display_order - b.display_order);
        setCategories(list);
        if (list.length > 0 && !selectedCategory) {
          setSelectedCategory(list[0]);
        }
      })
      .catch((err) => {
        setCategoriesError(err instanceof Error ? err.message : 'Failed to load categories');
      })
      .finally(() => setCategoriesLoading(false));
  }, [authHeader]);

  // ── 2. Fetch Products if Physical (is_gift_eligible=True only) ──
  useEffect(() => {
    if (!isPhysical) return;
    setProductsLoading(true);
    setProductsError(null);
    authedFetch('/uauth/api/v1/products/?is_gift_eligible=true', {
      headers: { Authorization: authHeader, Accept: 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json().catch(() => ({}));
        let list: any[] = [];
        if (Array.isArray(data)) list = data;
        else if (Array.isArray(data.data)) list = data.data;
        else if (Array.isArray(data.results)) list = data.results;

        // Ensure only is_gift_eligible=True products are included
        const eligibleList = list.filter((p) => {
          const val = p.is_gift_eligible;
          return val === true || val === 1 || String(val).toLowerCase() === 'true';
        });

        const norm: ProductItem[] = eligibleList.map((p) => ({
          id: String(p.id ?? ''),
          name: String(p.name ?? p.product_name ?? ''),
          category: String(p.category ?? p.product_category ?? 'Wellness'),
          price: parseFloat(String(p.price ?? p.base_price ?? 0)) || 0,
          currency: String(p.currency ?? 'KWD'),
          stock: p.stock != null ? Number(p.stock) : null,
          image: p.image ?? p.image1 ?? p.thumbnail ?? null,
          description: p.description ?? null,
          sku: p.sku ?? p.code ?? null,
          is_gift_eligible: true,
        }));
        setProducts(norm);
        if (norm.length > 0 && !selectedProduct) {
          setSelectedProduct(norm[0]);
        }
      })
      .catch((err) => {
        setProductsError(err instanceof Error ? err.message : 'Failed to load products');
      })
      .finally(() => setProductsLoading(false));
  }, [isPhysical, authHeader]);

  // ── 2b. Fetch Active Branches (all active branches including home service) ──
  useEffect(() => {
    setBranchesLoading(true);
    setBranchesError(null);
    authedFetch('/api/v1/branches?page_size=200', {
      headers: { Authorization: authHeader, Accept: 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json().catch(() => ({}));
        let list: any[] = [];
        if (Array.isArray(data)) list = data;
        else if (Array.isArray(data.data)) list = data.data;
        else if (Array.isArray(data.results)) list = data.results;

        const norm: Branch[] = list
          .filter((b) => b.status === 'active' || b.status === undefined || b.is_active !== false)
          .map((b) => ({
            id: String(b.id ?? b.branch_id ?? ''),
            branch_id: String(b.id ?? b.branch_id ?? ''),
            name: String(b.name ?? b.branch_name ?? ''),
            branch_name: String(b.name ?? b.branch_name ?? ''),
            city: b.city ?? '',
            address: b.address ?? '',
            image1: b.image1 ?? null,
            is_home_service: isHomeServiceBranch(b),
          }));
        setAllBranches(norm);
        if (norm.length > 0 && !selectedBranch) {
          setSelectedBranch(norm[0]);
        }
      })
      .catch((err) => {
        setBranchesError(err instanceof Error ? err.message : 'Failed to load branches');
      })
      .finally(() => setBranchesLoading(false));
  }, [authHeader]);

  // ── 3. Fetch Services ──
  useEffect(() => {
    setServicesLoading(true);
    authedFetch('/api/v1/services/?all=true', {
      headers: { Authorization: authHeader, Accept: 'application/json' },
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        setServices(Array.isArray(data) ? data : data.results ?? data.data ?? []);
      })
      .catch(() => setServices([]))
      .finally(() => setServicesLoading(false));
  }, [authHeader]);

  // ── 4. Fetch Full Service Detail ──
  const fetchFullDetail = useCallback(
    async (svc: SlimService) => {
      setDetailLoading(true);
      setDetailError(null);
      setFullDetail(null);
      setSelectedArrangt(null);
      setSelectedAddons([]);
      setExtraTime(0);
      try {
        const res = await authedFetch(`/api/v1/services/${svc.id}/full-detail/`, {
          headers: { Authorization: authHeader, Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`Error ${res.status}`);
        const data = await res.json().catch(() => ({}));
        const detail = (data.data ?? data) as ServiceFullDetail;

        setFullDetail(detail);

        // Pre-select first sorted arrangement available for this service in the selected branch
        if (selectedBranch && !isHomeServiceBranch(selectedBranch)) {
          const rawArrs = getBranchArrangementsForDetail(detail, selectedBranch);
          const groups = groupAndSortArrangements(rawArrs);
          if (groups.length > 0 && groups[0].list.length > 0) {
            setSelectedArrangt(groups[0].list[0]);
          }
        }
      } catch (err) {
        setDetailError(err instanceof Error ? err.message : 'Failed to load service details');
      } finally {
        setDetailLoading(false);
      }
    },
    [authHeader, selectedBranch]
  );

  const handleServiceSelect = useCallback(
    (svc: SlimService) => {
      setSelectedService(svc);
      fetchFullDetail(svc);
    },
    [fetchFullDetail]
  );

  const fetchExtraDetail = useCallback(
    async (svc: SlimService) => {
      setExtraLoading((m) => ({ ...m, [svc.id]: true }));
      try {
        const res = await authedFetch(`/api/v1/services/${svc.id}/full-detail/`, {
          headers: { Authorization: authHeader, Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`Error ${res.status}`);
        const data = await res.json().catch(() => ({}));
        const detail = (data.data ?? data) as ServiceFullDetail;
        setExtraDetails((m) => ({ ...m, [svc.id]: detail }));
        // Pre-select first sorted arrangement for this extra service in the selected branch
        if (selectedBranch && !isHomeServiceBranch(selectedBranch)) {
          const rawArrs = getBranchArrangementsForDetail(detail, selectedBranch);
          const groups = groupAndSortArrangements(rawArrs);
          const firstArr = groups[0]?.list[0] ?? null;
          setExtraSel((m) => ({
            ...m,
            [svc.id]: {
              addons: m[svc.id]?.addons ?? [],
              extraTime: m[svc.id]?.extraTime ?? 0,
              arrangement: firstArr,
            },
          }));
        }
      } catch {
        setExtraDetails((m) => ({ ...m, [svc.id]: { id: svc.id, name: svc.name } as ServiceFullDetail }));
      } finally {
        setExtraLoading((m) => ({ ...m, [svc.id]: false }));
      }
    },
    [authHeader, selectedBranch]
  );

  const removeExtra = (id: string) => {
    setExtraServices((prev) => prev.filter((x) => x.id !== id));
    setExtraDetails((m) => {
      const { [id]: _drop, ...rest } = m;
      return rest;
    });
    setExtraSel((m) => {
      const { [id]: _drop, ...rest } = m;
      return rest;
    });
  };

  // Multi-select toggle: the first selected service is the primary one
  const handleServiceToggle = (svc: SlimService) => {
    if (selectedService?.id === svc.id) {
      const [next, ...rest] = extraServices;
      if (next) {
        // promote the next service to primary (re-loads branches / rooms for it)
        removeExtra(next.id);
        setExtraServices(rest);
        handleServiceSelect(next);
      } else {
        setSelectedService(null);
        setFullDetail(null);
        setSelectedBranch(null);
        setSelectedArrangt(null);
        setSelectedAddons([]);
        setExtraTime(0);
      }
      return;
    }
    if (extraServices.some((x) => x.id === svc.id)) {
      removeExtra(svc.id);
      return;
    }
    if (!selectedService) {
      handleServiceSelect(svc);
      return;
    }
    setExtraServices((prev) => [...prev, svc]);
    setExtraSel((m) => ({ ...m, [svc.id]: { addons: [], extraTime: 0, arrangement: null } }));
    fetchExtraDetail(svc);
  };

  // Sync recipient picker to text inputs
  const handleSelectRecipient = (c: Customer) => {
    setRecipient(c);
    setRecipientName(customerLabel(c));
    let rawPhone = (customerPhone(c) || '').trim();
    if (rawPhone) {
      const matched = COUNTRY_CODES.find((item) => rawPhone.startsWith(item.code));
      if (matched) {
        setRecipientCountryCode(matched.code);
        setRecipientPhone(rawPhone.slice(matched.code.length).trim());
      } else if (rawPhone.startsWith('00')) {
        const without00 = '+' + rawPhone.slice(2);
        const matched00 = COUNTRY_CODES.find((item) => without00.startsWith(item.code));
        if (matched00) {
          setRecipientCountryCode(matched00.code);
          setRecipientPhone(without00.slice(matched00.code.length).trim());
        } else {
          setRecipientPhone(rawPhone);
        }
      } else {
        const matchedNoPlus = COUNTRY_CODES.find((item) => rawPhone.startsWith(item.code.replace('+', '')));
        if (matchedNoPlus) {
          setRecipientCountryCode(matchedNoPlus.code);
          setRecipientPhone(rawPhone.slice(matchedNoPlus.code.replace('+', '').length).trim());
        } else {
          setRecipientPhone(rawPhone);
        }
      }
    }
    if (c.email) setRecipientEmail(c.email);
  };

  // Sync sender picker to text inputs
  const handleSelectSender = (c: Customer) => {
    setSender(c);
    setSenderName(customerLabel(c));
    let rawPhone = (customerPhone(c) || '').trim();
    if (rawPhone) {
      const matched = COUNTRY_CODES.find((item) => rawPhone.startsWith(item.code));
      if (matched) {
        setSenderCountryCode(matched.code);
        setSenderPhone(rawPhone.slice(matched.code.length).trim());
      } else if (rawPhone.startsWith('00')) {
        const without00 = '+' + rawPhone.slice(2);
        const matched00 = COUNTRY_CODES.find((item) => without00.startsWith(item.code));
        if (matched00) {
          setSenderCountryCode(matched00.code);
          setSenderPhone(without00.slice(matched00.code.length).trim());
        } else {
          setSenderPhone(rawPhone);
        }
      } else {
        const matchedNoPlus = COUNTRY_CODES.find((item) => rawPhone.startsWith(item.code.replace('+', '')));
        if (matchedNoPlus) {
          setSenderCountryCode(matchedNoPlus.code);
          setSenderPhone(rawPhone.slice(matchedNoPlus.code.replace('+', '').length).trim());
        } else {
          setSenderPhone(rawPhone);
        }
      }
    } else {
      setSenderPhone('');
    }
  };

  // ── Totals Calculation ──
  const isPackagedService = Boolean(
    selectedService?.is_packaged_services === true ||
    String(selectedService?.is_packaged_services).toLowerCase() === 'true' ||
    (selectedService as any)?.is_packaged === true ||
    String((selectedService as any)?.is_packaged).toLowerCase() === 'true' ||
    fullDetail?.is_packaged_services === true ||
    String(fullDetail?.is_packaged_services).toLowerCase() === 'true' ||
    (fullDetail as any)?.is_packaged === true ||
    String((fullDetail as any)?.is_packaged).toLowerCase() === 'true'
  );

  useEffect(() => {
    if (isPackagedService && selectedAddons.length > 0) {
      setSelectedAddons([]);
    }
  }, [isPackagedService, selectedAddons.length]);

  const isHome = isHomeServiceBranch(selectedBranch);
  const currency = fullDetail?.currency ?? selectedService?.currency ?? 'KWD';
  const productPrice = isPhysical && selectedProduct ? parseFloat(String(selectedProduct.price)) || 0 : 0;
  const basePrice = isHome
    ? parseFloat(
        String(
          fullDetail?.home_service_price ??
          selectedService?.home_service_price ??
          fullDetail?.base_price ??
          fullDetail?.price ??
          selectedService?.base_price ??
          selectedService?.price ??
          '0'
        )
      ) || 0
    : parseFloat(
        String(
          fullDetail?.base_price ?? fullDetail?.price ?? selectedService?.base_price ?? selectedService?.price ?? '0'
        )
      ) || 0;
  const baseDuration = fullDetail?.duration_minutes ?? selectedService?.duration_minutes ?? 60;
  const addonPrice = isPackagedService ? 0 : selectedAddons.reduce((s, a) => s + (parseFloat(a.price) || 0), 0);
  const addonDur = isPackagedService ? 0 : selectedAddons.reduce((s, a) => s + (a.duration_minutes || 0), 0);
  const arrangPriceRaw = isHome ? null : (selectedArrangt?.arrangement_price ?? selectedArrangt?.price);
  const arrangPrice = parseFloat(String(arrangPriceRaw ?? '')) || 0;

  // Only offer extra time when the service defines both extra_minutes and price_for_extra_minutes (> 0)
  const svcExtraMinutes = Number(fullDetail?.extra_minutes ?? selectedService?.extra_minutes ?? 0) || 0;
  const svcExtraPrice = isHome
    ? Number(
        fullDetail?.home_price_for_extra_minutes ??
        selectedService?.home_price_for_extra_minutes ??
        fullDetail?.price_for_extra_minutes ??
        selectedService?.price_for_extra_minutes ??
        0
      ) || 0
    : Number(fullDetail?.price_for_extra_minutes ?? selectedService?.price_for_extra_minutes ?? 0) || 0;
  const hasExtraTime = svcExtraMinutes > 0 && svcExtraPrice > 0;

  // Extra time price = (requested minutes / service extra_minutes) * service price_for_extra_minutes
  const calcExtraPrice = (mins: number) =>
    hasExtraTime && mins > 0 ? parseFloat(((mins / svcExtraMinutes) * svcExtraPrice).toFixed(3)) : 0;

  useEffect(() => {
    if (!hasExtraTime && extraTime !== 0) setExtraTime(0);
  }, [hasExtraTime, extraTime]);

  const extraTimePrice = calcExtraPrice(extraTime);
  // Additional services: arrangement price (falls back to base price), add-ons, extra time
  const isPackagedOf = (svc: SlimService, d?: ServiceFullDetail) =>
    Boolean(
      svc.is_packaged_services === true ||
        String(svc.is_packaged_services).toLowerCase() === 'true' ||
        (d as any)?.is_packaged_services === true ||
        String((d as any)?.is_packaged_services).toLowerCase() === 'true'
    );
  const extraArrangementPrice = (svc: SlimService, chosenArr: Arrangement | null): number => {
    const d = extraDetails[svc.id];
    if (isHome) {
      return parseFloat(String(d?.home_service_price ?? svc.home_service_price ?? d?.base_price ?? d?.price ?? svc.base_price ?? svc.price ?? '0')) || 0;
    }
    const base = parseFloat(String(d?.base_price ?? d?.price ?? svc.base_price ?? svc.price ?? '0')) || 0;
    return parseFloat(String(chosenArr?.arrangement_price ?? chosenArr?.price ?? '')) || base;
  };
  const extraRates = (svc: SlimService) => {
    const d = extraDetails[svc.id];
    const mins = Number(d?.extra_minutes ?? svc.extra_minutes ?? 0) || 0;
    const price = isHome
      ? Number(d?.home_price_for_extra_minutes ?? svc.home_price_for_extra_minutes ?? d?.price_for_extra_minutes ?? svc.price_for_extra_minutes ?? 0) || 0
      : Number(d?.price_for_extra_minutes ?? svc.price_for_extra_minutes ?? 0) || 0;
    return { mins, price, has: mins > 0 && price > 0 };
  };
  const extraBreakdown = extraServices.map((svc) => {
    const d = extraDetails[svc.id];
    const sel = extraSel[svc.id] ?? { addons: [], extraTime: 0, arrangement: null };
    const packaged = isPackagedOf(svc, d);
    const rates = extraRates(svc);
    const svcArrs = getBranchArrangementsForDetail(d, selectedBranch);
    const svcArrangementGroups = groupAndSortArrangements(svcArrs);
    const arrangement = isHome
      ? null
      : sel.arrangement && svcArrs.some((a) => a.id === sel.arrangement?.id)
      ? sel.arrangement
      : svcArrangementGroups[0]?.list[0] ?? null;
    const rawSvcAddons = packaged
      ? []
      : arrangement?.addons?.length
      ? arrangement.addons
      : ((d as any)?.addons ?? (svc as any)?.addons ?? []);
    const availableAddons: AddonItem[] = isHome
      ? rawSvcAddons.filter((a: any) => a.is_available_for_home_service !== false)
      : rawSvcAddons;
    const addonsList = packaged ? [] : sel.addons;
    const price = extraArrangementPrice(svc, arrangement);
    const addonsPrice = addonsList.reduce((t, a) => t + (parseFloat(a.price) || 0), 0);
    const addonsDur = addonsList.reduce((t, a) => t + (a.duration_minutes || 0), 0);
    const extraMins = rates.has ? sel.extraTime : 0;
    const extraPrice = rates.has && extraMins > 0 ? parseFloat(((extraMins / rates.mins) * rates.price).toFixed(3)) : 0;
    const dur = Number(d?.duration_minutes ?? svc.duration_minutes ?? 60) || 60;
    return {
      svc,
      detail: d,
      packaged,
      rates,
      arrangements: svcArrs,
      arrangementGroups: svcArrangementGroups,
      arrangement,
      availableAddons,
      addonsList,
      price,
      addonsPrice,
      extraMins,
      extraPrice,
      duration: dur + addonsDur + extraMins,
      total: price + addonsPrice + extraPrice,
      baseDuration: dur,
    };
  });
  const extrasTotalPrice = extraBreakdown.reduce((t, e) => t + e.total, 0);
  const extrasTotalDuration = extraBreakdown.reduce((t, e) => t + e.duration, 0);
  const subtotalPrice = productPrice + (arrangPrice || basePrice) + addonPrice + extraTimePrice + extrasTotalPrice;
  const rawDiscountNum = allowDiscount && discountRequestedBy.trim()
    ? Math.max(0, parseFloat(discount) || 0)
    : 0;
  const discountValidation = validateDiscountInput(subtotalPrice, rawDiscountNum, discountRequestedBy);
  const discountAmount = discountValidation.valid ? rawDiscountNum : 0;
  const totalPrice = Math.max(0, subtotalPrice - discountAmount);
  const totalDuration = (baseDuration || 60) + addonDur + extraTime + extrasTotalDuration;

  // Branches & Primary Service Arrangements (per-service, NOT intersected across services)
  const branches: Branch[] = useMemo(() => {
    const all = (fullDetail?.branches ?? []).filter((b) => !isHomeServiceBranch(b));
    const details = extraServices.map((e) => extraDetails[e.id]).filter((d): d is ServiceFullDetail => Boolean(d?.branches?.length));
    if (details.length === 0) return all;
    return all.filter((b) => {
      const bid = b.id ?? b.branch_id;
      return details.every((d) => d.branches!.some((x) => !isHomeServiceBranch(x) && (x.id ?? x.branch_id) === bid));
    });
  }, [fullDetail, extraServices, extraDetails]);

  const arrangements: Arrangement[] = useMemo(
    () => getBranchArrangementsForDetail(fullDetail, selectedBranch),
    [fullDetail, selectedBranch]
  );

  // Rooms of the same arrangement type are offered as a single choice, sorted in order
  const arrangementGroups = useMemo(() => groupAndSortArrangements(arrangements), [arrangements]);

  // Keep primary service arrangement synced when branch or detail changes
  useEffect(() => {
    if (isHome) {
      if (selectedArrangt !== null) setSelectedArrangt(null);
      return;
    }
    if (arrangementGroups.length === 0) {
      if (selectedArrangt !== null) setSelectedArrangt(null);
      return;
    }
    if (!selectedArrangt || !arrangements.some((a) => a.id === selectedArrangt.id)) {
      setSelectedArrangt(arrangementGroups[0].list[0] ?? null);
      setSelectedAddons([]);
    }
  }, [isHome, arrangementGroups, arrangements, selectedArrangt]);

  // Keep each extra service's arrangement synced when branch or its detail changes
  useEffect(() => {
    if (extraServices.length === 0) return;
    setExtraSel((prev) => {
      let changed = false;
      const next: typeof prev = { ...prev };
      for (const svc of extraServices) {
        const d = extraDetails[svc.id];
        if (!d) continue;
        const cur = prev[svc.id] ?? { addons: [], extraTime: 0, arrangement: null };
        if (isHome) {
          if (cur.arrangement !== null) {
            next[svc.id] = { ...cur, arrangement: null };
            changed = true;
          }
          continue;
        }
        const svcArrs = getBranchArrangementsForDetail(d, selectedBranch);
        const groups = groupAndSortArrangements(svcArrs);
        const firstArr = groups[0]?.list[0] ?? null;
        if (!cur.arrangement || !svcArrs.some((a) => a.id === cur.arrangement?.id)) {
          if (cur.arrangement?.id !== firstArr?.id) {
            next[svc.id] = { ...cur, arrangement: firstArr, addons: [] };
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [isHome, selectedBranch, extraServices, extraDetails]);

  // Single combined, deduplicated list of available add-ons across all selected non-packaged services
  const addons: AddonItem[] = useMemo(() => {
    if (isPackagedService) return [];
    const seen = new Set<string>();
    const combined: AddonItem[] = [];
    const pushList = (list: AddonItem[] | undefined | null) => {
      if (!Array.isArray(list)) return;
      for (const a of list) {
        if (!a?.id || seen.has(a.id)) continue;
        if (isHome && a.is_available_for_home_service === false) continue;
        seen.add(a.id);
        combined.push(a);
      }
    };
    const primaryRaw = selectedArrangt?.addons?.length
      ? selectedArrangt.addons
      : ((fullDetail as any)?.addons ?? (selectedService as any)?.addons ?? []);
    pushList(primaryRaw);
    for (const e of extraBreakdown) {
      if (!e.packaged) {
        pushList(e.availableAddons);
      }
    }
    return combined;
  }, [isPackagedService, isHome, selectedArrangt, fullDetail, selectedService, extraBreakdown]);

  // Keep selectedAddons pruned to currently available voucher add-ons
  useEffect(() => {
    setSelectedAddons((prev) => {
      if (prev.length === 0) return prev;
      const validIds = new Set(addons.map((a) => a.id));
      const next = prev.filter((a) => validIds.has(a.id));
      return next.length === prev.length ? prev : next;
    });
  }, [addons]);

  const toggleAddon = (addon: AddonItem, checked: boolean) =>
    setSelectedAddons((prev) => (checked ? [...prev, addon] : prev.filter((a) => a.id !== addon.id)));

  // Filtered products (only is_gift_eligible)
  const filteredProducts = useMemo(() => {
    const eligible = products.filter((p) => p.is_gift_eligible !== false);
    if (!productSearch.trim()) return eligible;
    const q = productSearch.toLowerCase();
    return eligible.filter((p) => p.name.toLowerCase().includes(q) || (p.sku && p.sku.toLowerCase().includes(q)));
  }, [products, productSearch]);

  // Available services filtered by selected branch
  const availableServices = useMemo(() => {
    let list = services;
    if (selectedBranch) {
      list = list.filter((s) => isServiceCompatibleWithBranch(s, selectedBranch));
    }
    if (serviceSearch.trim()) {
      const q = serviceSearch.trim().toLowerCase();
      list = list.filter((s) => s.name.toLowerCase().includes(q));
    }
    return list;
  }, [services, selectedBranch, serviceSearch, isServiceCompatibleWithBranch]);

  // Validation
  const stepCategoryValid = !!selectedCategory;
  const stepProductValid = !isPhysical || !!selectedProduct;
  const extraStillLoading = extraServices.some((e) => extraLoading[e.id] || !extraDetails[e.id]);
  const allExtrasHaveRoom =
    isHome ||
    extraBreakdown.every((e) => e.arrangementGroups.length === 0 || Boolean(e.arrangement));
  const stepServiceValid =
    !!selectedService &&
    !!selectedBranch &&
    (isHome || !!selectedArrangt) &&
    allExtrasHaveRoom &&
    !detailLoading &&
    !extraStillLoading;
  const effectiveRecipientPhone = recipientPhone.trim() || (recipient ? (customerPhone(recipient) || '').trim() : '');
  const recipientLocalPhone = sanitizeLocalPhone(effectiveRecipientPhone, recipientCountryCode);
  const recipientPhoneValid = isValidLocalPhone(recipientLocalPhone, recipientCountryCode);
  const effectiveSenderPhone = senderPhone.trim() || (sender ? (customerPhone(sender) || '').trim() : '');
  const senderLocalPhone = sanitizeLocalPhone(effectiveSenderPhone, senderCountryCode);
  const senderPhoneValid = !effectiveSenderPhone && !sender ? true : isValidLocalPhone(senderLocalPhone, senderCountryCode);
  const senderNameValid = (senderName.trim() || (sender ? customerLabel(sender) : '')).trim().length > 0;
  const scheduledValid =
    deliveryMode === 'on_activation' ||
    (deliveryMode === 'scheduled' &&
      Boolean(scheduledDeliveryDate) &&
      Boolean(scheduledDeliveryTime) &&
      new Date(`${scheduledDeliveryDate}T${scheduledDeliveryTime}:00`).getTime() > Date.now());
  const stepRecipientValid =
    recipientName.trim().length > 0 &&
    recipientPhoneValid &&
    senderNameValid &&
    senderPhoneValid &&
    scheduledValid;

  // ── Navigation Logic ──
  const handleNextFromCategory = () => {
    if (!selectedCategory) return;
    if (isPhysical) {
      setStep(productStepNumber); // 2: Product
    } else {
      setStep(branchStepNumber); // 2: Branch
    }
  };

  const handleNextFromProduct = () => {
    if (!selectedProduct) return;
    setStep(branchStepNumber); // 3: Branch
  };

  const handleSelectBranchInStep = (b: Branch) => {
    setSelectedBranch(b);
    if (selectedService && !isServiceCompatibleWithBranch(selectedService, b)) {
      setSelectedService(null);
      setSelectedArrangt(null);
      setSelectedAddons([]);
    }
    setExtraServices((prev) => prev.filter((s) => isServiceCompatibleWithBranch(s, b)));
    setStep(serviceStepNumber);
  };

  const handleNextFromBranch = () => {
    if (!selectedBranch) return;
    setStep(serviceStepNumber);
  };

  const handleNextFromService = () => {
    if (!stepServiceValid) return;
    setStep(recipientStepNumber);
  };

  const handleBack = () => {
    if (step === recipientStepNumber) {
      setStep(serviceStepNumber);
    } else if (step === serviceStepNumber) {
      setStep(branchStepNumber);
    } else if (step === branchStepNumber) {
      if (isPhysical) setStep(productStepNumber);
      else setStep(1);
    } else if (step === productStepNumber) {
      setStep(1);
    }
  };

  const cleanPhoneDigits = effectiveRecipientPhone.replace(/\D/g, '');
  const cleanCodeDigits = recipientCountryCode.replace(/\D/g, '');
  let computedRecipientPhone = effectiveRecipientPhone;
  if (computedRecipientPhone) {
    if (computedRecipientPhone.startsWith('+')) {
      computedRecipientPhone = `+${cleanPhoneDigits}`;
    } else if (cleanCodeDigits && cleanPhoneDigits.startsWith(cleanCodeDigits)) {
      computedRecipientPhone = `+${cleanPhoneDigits}`;
    } else if (effectiveRecipientPhone) {
      computedRecipientPhone = `${recipientCountryCode}${cleanPhoneDigits}`;
    }
  }

  const cleanSenderPhoneDigits = effectiveSenderPhone.replace(/\D/g, '');
  const cleanSenderCodeDigits = senderCountryCode.replace(/\D/g, '');
  let computedSenderPhone = effectiveSenderPhone;
  if (computedSenderPhone) {
    if (computedSenderPhone.startsWith('+')) {
      computedSenderPhone = `+${cleanSenderPhoneDigits}`;
    } else if (cleanSenderCodeDigits && cleanSenderPhoneDigits.startsWith(cleanSenderCodeDigits)) {
      computedSenderPhone = `+${cleanSenderPhoneDigits}`;
    } else if (effectiveSenderPhone) {
      computedSenderPhone = `${senderCountryCode}${cleanSenderPhoneDigits}`;
    }
  }
  const resolvedSenderName = senderName.trim() || (sender ? customerLabel(sender) : '');

  // ── Build Voucher Payload & Submit (Requirement 1.vi) ──
  const handleConfirmPaymentAndCreateVoucher = async (
    opts?: { paymentLink?: boolean }
  ): Promise<{ id: string; voucher_number?: string | null }> => {
    const isLinkFlow = opts?.paymentLink === true;
    setPaymentSubmitLoading(true);
    setPaymentSubmitError(null);

    const svcCategory = fullDetail?.category ?? selectedService?.category ?? '';
    const arrRaw = selectedArrangt as unknown as Record<string, unknown>;
    const arrName = selectedArrangt?.arrangement_name ?? String(arrRaw?.name ?? 'Room');
    const customerId = sender?.id ?? '';

    const payload = {
      gift_category: (selectedCategory?.code ?? 'DIGITAL').toLowerCase(),
      gift_category_id: selectedCategory?.id ?? '',
      gift_category_code: selectedCategory?.code ?? 'DIGITAL',
      category_data: {
        id: selectedCategory?.id ?? '',
        code: selectedCategory?.code ?? '',
        title: selectedCategory?.title ?? '',
        description: selectedCategory?.description ?? '',
        image: selectedCategory?.image ?? '',
      },
      ...(isPhysical && selectedProduct
        ? {
            product_id: selectedProduct.id,
            product_data: {
              id: selectedProduct.id,
              name: selectedProduct.name,
              price: selectedProduct.price,
              image: selectedProduct.image,
              category: selectedProduct.category,
            },
            ordered_items: [
              {
                product_id: selectedProduct.id,
                sku: selectedProduct.sku ?? '',
                name: selectedProduct.name,
                price: selectedProduct.price,
                quantity: 1,
                image: selectedProduct.image,
                total_price: selectedProduct.price,
                currency,
              },
            ],
            digital_product_data: null,
          }
        : {
            digital_product_data: {
              id: selectedCategory?.id ?? '',
              title: selectedCategory?.title ?? '',
              name: selectedService?.name ?? '',
              category_code: selectedCategory?.code ?? 'DIGITAL',
            },
            ordered_items: null,
          }),
      service_id: selectedService?.id ?? '',
      service_data: {
        name: selectedService?.name ?? '',
        category: svcCategory,
        base_price: basePrice,
        duration_minutes: baseDuration,
      },
      // Multi-service: every gifted service with its own room/arrangement, add-ons, and extra time.
      // (Legacy single-service fields above/below mirror the first service / aggregates.)
      services: [
        {
          service_id: selectedService?.id ?? '',
          service_data: {
            id: selectedService?.id ?? '',
            name: selectedService?.name ?? '',
            category: svcCategory,
            base_price: arrangPrice || basePrice,
            duration_minutes: baseDuration,
          },
          ...(!isHome && selectedArrangt
            ? {
                service_arrangement_id: selectedArrangt.id,
                service_arrangement_data: {
                  id: selectedArrangt.id,
                  room: arrName,
                  arrangement_name: arrName,
                  arrangement_type: selectedArrangt.arrangement_type ?? 'room',
                  image: selectedArrangt.image ?? '',
                  effective_price: arrangPrice || basePrice,
                },
              }
            : {}),
          addons: isPackagedService
            ? []
            : selectedAddons.map((a) => ({
                addon_id: a.id,
                id: a.id,
                name: a.name,
                price: a.price,
                duration_minutes: a.duration_minutes,
                duration: a.duration_minutes,
              })),
          extra_time: extraTime,
          price_for_extra_time: extraTimePrice,
        },
        ...extraBreakdown.map((e) => {
          const eArrName = e.arrangement ? getArrangementLabel(e.arrangement) : '';
          return {
            service_id: e.svc.id,
            service_data: {
              id: e.svc.id,
              name: e.svc.name,
              category: e.detail?.category ?? e.svc.category ?? '',
              base_price: e.price,
              duration_minutes: e.baseDuration,
            },
            ...(!isHome && e.arrangement
              ? {
                  service_arrangement_id: e.arrangement.id,
                  service_arrangement_data: {
                    id: e.arrangement.id,
                    room: eArrName,
                    arrangement_name: eArrName,
                    arrangement_type: e.arrangement.arrangement_type ?? 'room',
                    image: e.arrangement.image ?? '',
                    effective_price: e.price,
                  },
                }
              : {}),
            addons: e.addonsList.map((a) => ({
              addon_id: a.id,
              id: a.id,
              name: a.name,
              price: a.price,
              duration_minutes: a.duration_minutes,
              duration: a.duration_minutes,
            })),
            extra_time: e.extraMins,
            price_for_extra_time: e.extraPrice,
          };
        }),
      ],
      branch_id: selectedBranch?.id ?? selectedBranch?.branch_id ?? '',
      branch_data: {
        name: selectedBranch?.name ?? selectedBranch?.branch_name ?? '',
        branch_id: selectedBranch?.id ?? selectedBranch?.branch_id ?? '',
      },
      service_arrangement_id: selectedArrangt?.id ?? '',
      service_arrangement_data: {
        room: arrName,
        arrangement_name: arrName,
        arrangement_type: selectedArrangt?.arrangement_type ?? 'room',
        image: selectedArrangt?.image ?? '',
      },
      addons: [
        ...(isPackagedService ? [] : selectedAddons),
        ...extraBreakdown.flatMap((e) => e.addonsList),
      ].map((a) => ({
        addon_id: a.id,
        id: a.id,
        name: a.name,
        price: a.price,
        duration: a.duration_minutes,
      })),
      extra_time: extraTime + extraBreakdown.reduce((t, e) => t + e.extraMins, 0),
      price_for_extra_time: parseFloat(
        (extraTimePrice + extraBreakdown.reduce((t, e) => t + e.extraPrice, 0)).toFixed(3)
      ),
      total_duration: totalDuration,
      total_amount: totalPrice,
      discount: discountAmount,
      discount_requested_by: discountAmount > 0 ? discountRequestedBy.trim() : null,
      currency,
      recipient_phone: computedRecipientPhone,
      recipient_id: recipient?.id || null,
      gift_to: recipientName.trim() || null,
      recipient_data: {
        name: recipientName.trim(),
        phone_number: computedRecipientPhone,
        email: recipientEmail,
      },
      sender_id: sender?.id || null,
      gift_from: resolvedSenderName || null,
      sender_data: {
        id: sender?.id ?? '',
        name: resolvedSenderName,
        phone_number: computedSenderPhone || '',
        email: sender?.email ?? '',
      },
      gift_message: giftMessage,
      gift_template: giftTemplate,
      delivery_mode: deliveryMode,
      scheduled_delivery_at:
        deliveryMode === 'scheduled' && scheduledDeliveryDate && scheduledDeliveryTime
          ? `${scheduledDeliveryDate}T${scheduledDeliveryTime}:00`
          : null,
      payment_provider: 'MyFatoorah',
      payment_method: 'DirectLink',
      payment_through: 'desk',
      source: 'desk',
      payment_status: isLinkFlow ? 'initiated' : 'success',
      status: isLinkFlow
        ? 'payment_pending'
        : deliveryMode === 'scheduled'
        ? 'scheduled'
        : 'active',
      created_by: currentUser?.id ? String(currentUser.id) : null,
      created_by_name: currentUser?.name || '',
      created_by_role: roleInfo?.role_name || currentUser?.role_name || currentUser?.role || currentUser?.user_type || 'Staff',
      created_by_user: currentUser?.name || '',
      created_by_user_data: currentUser ? {
        id: String(currentUser.id),
        name: currentUser.name,
        role: roleInfo?.role_name || currentUser?.role_name || currentUser?.role || currentUser?.user_type || 'Staff',
        phone_number: currentUser.phone_number || '',
        email: currentUser.email || '',
      } : {},
      referenced_by: currentUser?.id ? String(currentUser.id) : null,
      referenced_by_name: currentUser?.name || '',
      transaction_id: null,
      reference_id: null,
      receipt_image: null,
      invoice_id: null,
      payment_notes: null,
      payment_data: {
        transaction_id: null,
        reference_id: null,
        receipt_image: null,
        invoice_id: null,
        payment_notes: null,
        payment_provider: 'MyFatoorah',
        payment_method: 'DirectLink',
      },
    };

    try {
      const voucherUrl = customerId
        ? `/booknpay/api/v1/vouchers/?customer_id=${encodeURIComponent(customerId)}`
        : '/booknpay/api/v1/vouchers/';

      const res = await authedFetch(voucherUrl, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-User-Id': currentUser?.id ? String(currentUser.id) : '',
          'X-User-Name': encodeURIComponent(currentUser?.name || ''),
          'X-User-Role': encodeURIComponent(roleInfo?.role_name || currentUser?.role_name || currentUser?.role || currentUser?.user_type || 'Staff'),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        let detail = '';
        if (typeof data?.detail === 'string') {
          detail = data.detail;
        } else if (Array.isArray(data?.detail)) {
          detail = data.detail.map((d: { msg?: string }) => d.msg || JSON.stringify(d)).join('; ');
        } else if (data?.error) {
          if (typeof data.error === 'string') {
            detail = data.error;
          } else if (Array.isArray(data.error.detail)) {
            detail = data.error.detail.map((d: { msg?: string }) => d.msg || JSON.stringify(d)).join('; ');
          } else {
            detail = data.error.message || JSON.stringify(data.error);
          }
        } else if (data?.message) {
          detail = typeof data.message === 'string' ? data.message : JSON.stringify(data.message);
        } else {
          detail = JSON.stringify(data);
        }
        throw new Error(detail || `Server error ${res.status}`);
      }

      const created = ((data as Record<string, unknown>)?.data ?? data) as Record<string, unknown>;
      const newId = String(created?.id ?? created?.voucher_id ?? '');
      if (!newId) throw new Error('Voucher created but its ID was not returned.');
      const newNumber = (created?.voucher_number as string) || (created?.secret_code as string) || null;
      return { id: newId, voucher_number: newNumber };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create gift voucher';
      setPaymentSubmitError(msg);
      throw err;
    } finally {
      setPaymentSubmitLoading(false);
    }
  };

  const handleCreateVoucherForPaymentLink = async (): Promise<{ targetId: string; targetNumber?: string | null }> => {
    if (createdVoucher) {
      return { targetId: createdVoucher.id, targetNumber: createdVoucher.voucher_number };
    }
    const created = await handleConfirmPaymentAndCreateVoucher({ paymentLink: true });
    if (!created?.id) throw new Error('Voucher was not created.');
    setCreatedVoucher(created);
    return { targetId: created.id, targetNumber: created.voucher_number };
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
        {/* Backdrop */}
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

        {/* Modal shell */}
        <div
          onScroll={(e) => {
            if (e.currentTarget.scrollTop !== 0) {
              e.currentTarget.scrollTop = 0;
            }
          }}
          className="relative z-10 flex flex-col w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl transition-all duration-200"
          style={{
            height: 'min(92vh, 820px)',
            background: B.cardBg,
            border: `1.5px solid ${B.linen}`,
          }}
        >
          {/* ── Header ── */}
          <div
            className="shrink-0 flex items-center justify-between gap-4 px-6 py-4"
            style={{ background: B.espresso }}
          >
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: 'rgba(255,255,255,0.15)' }}>
                <Gift className="h-5 w-5 text-white" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-white">Create Gift Voucher</h2>
                <p className="text-[11px]" style={{ color: B.linen }}>
                  {selectedCategory?.title ?? 'Personalized Luxury Spa Gifts & Wellness Products'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl transition cursor-pointer hover:bg-white/20"
              style={{ background: 'rgba(255,255,255,0.12)' }}
              aria-label="Close"
            >
              <X className="h-4 w-4 text-white" />
            </button>
          </div>

          {/* ── Dynamic Step bar ── */}
          <StepBar step={step} isPhysical={isPhysical} />

          {/* ── Scrollable body ── */}
          <div
            className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-6"
            style={{ background: B.bg, scrollbarWidth: 'thin', scrollbarColor: `${B.linen} transparent` }}
          >
            {/* ══ STEP 1: CHOOSE GIFT CATEGORY (Requirement 1.i) ══ */}
            {step === 1 && (
              <div className="space-y-4">
                <SectionLabel icon={Gift} label="Choose Gift Category" />

                {categoriesLoading && (
                  <div className="flex flex-col items-center justify-center py-12 gap-3">
                    <Loader2 className="h-8 w-8 animate-spin" style={{ color: B.espresso }} />
                    <p className="text-xs text-muted-foreground">Loading gift categories…</p>
                  </div>
                )}

                {categoriesError && (
                  <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
                    <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                    <p className="text-xs text-destructive">{categoriesError}</p>
                  </div>
                )}

                {!categoriesLoading && categories.length === 0 && !categoriesError && (
                  <p className="text-xs text-muted-foreground py-4 text-center">No gift categories available.</p>
                )}

                {!categoriesLoading && categories.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {categories.map((cat) => {
                      const isSel = selectedCategory?.id === cat.id;
                      const isDig = cat.code === 'DIGITAL';
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={cn(
                            'group relative flex flex-col rounded-2xl border-2 text-left overflow-hidden transition-all duration-200 cursor-pointer p-4',
                            isSel ? 'shadow-md' : 'hover:border-border hover:shadow-sm'
                          )}
                          style={{
                            borderColor: isSel ? B.espresso : B.linen,
                            background: isSel ? '#ffffff' : B.cardBg,
                          }}
                        >
                          {/* Image preview banner */}
                          <div className="relative w-full h-36 rounded-xl overflow-hidden mb-3 bg-muted">
                            {cat.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={cat.image}
                                alt={cat.title}
                                className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div
                                className="w-full h-full flex items-center justify-center"
                                style={{ background: B.pillBg }}
                              >
                                {isDig ? (
                                  <Sparkles className="h-10 w-10" style={{ color: B.espresso }} />
                                ) : (
                                  <Package className="h-10 w-10" style={{ color: B.espresso }} />
                                )}
                              </div>
                            )}

                            {/* Badge */}
                            <span
                              className="absolute top-2.5 left-2.5 rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-md shadow-sm"
                              style={{
                                background: isDig ? 'rgba(76,29,149,0.85)' : 'rgba(84,60,48,0.85)',
                                color: '#ffffff',
                              }}
                            >
                              {cat.code}
                            </span>

                            {/* Selected Checkmark */}
                            {isSel && (
                              <div
                                className="absolute top-2.5 right-2.5 h-6 w-6 rounded-full grid place-items-center shadow-md"
                                style={{ background: B.espresso }}
                              >
                                <Check className="h-3.5 w-3.5 text-white" />
                              </div>
                            )}
                          </div>

                          {/* Content */}
                          <h3 className="text-sm font-extrabold leading-snug mb-1" style={{ color: B.textMain }}>
                            {cat.title}
                          </h3>
                          <p className="text-[11px] leading-relaxed line-clamp-2 text-muted-foreground">
                            {cat.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ══ STEP 2 (PHYSICAL ONLY): CHOOSE PRODUCT (Requirement 1.ii) ══ */}
            {step === 2 && isPhysical && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <SectionLabel icon={ShoppingBag} label="Choose Wellness Product" />
                  <span className="text-[11px] text-muted-foreground">{filteredProducts.length} products available</span>
                </div>

                {/* Search */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products by title or SKU…"
                    className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-4 text-xs outline-none transition focus:border-primary"
                  />
                </div>

                {productsLoading && (
                  <div className="flex flex-col items-center justify-center py-12 gap-3">
                    <Loader2 className="h-8 w-8 animate-spin" style={{ color: B.espresso }} />
                    <p className="text-xs text-muted-foreground">Loading products…</p>
                  </div>
                )}

                {productsError && (
                  <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
                    <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                    <p className="text-xs text-destructive">{productsError}</p>
                  </div>
                )}

                {!productsLoading && filteredProducts.length === 0 && (
                  <p className="text-xs text-muted-foreground py-6 text-center">No products matching your search.</p>
                )}

                {!productsLoading && filteredProducts.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
                    {filteredProducts.map((p) => {
                      const isSel = selectedProduct?.id === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedProduct(p)}
                          className={cn(
                            'group flex items-start gap-3 rounded-2xl border-2 p-3 text-left transition cursor-pointer',
                            isSel ? 'shadow-sm' : 'hover:border-border hover:bg-card/90'
                          )}
                          style={{
                            borderColor: isSel ? B.espresso : B.linen,
                            background: isSel ? B.cardBg : B.cardBg,
                          }}
                        >
                          <div className="relative h-16 w-16 shrink-0 rounded-xl overflow-hidden bg-muted">
                            {p.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.image} alt={p.name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="h-full w-full flex items-center justify-center text-muted-foreground">
                                <Package className="h-6 w-6" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1 mb-0.5">
                              <p className="text-xs font-bold truncate" style={{ color: B.textMain }}>
                                {p.name}
                              </p>
                              {isSel && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                            </div>
                            {p.category && (
                              <span className="inline-block text-[10px] text-muted-foreground truncate mb-1">
                                {p.category}
                              </span>
                            )}
                            <p className="text-xs font-extrabold" style={{ color: B.espresso }}>
                              {fmtPrice(p.price, p.currency || 'KWD')}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ══ STEP: CHOOSE BRANCH (Step 2 for Digital, Step 3 for Physical) ══ */}
            {step === branchStepNumber && (() => {
              const visibleBranches = SHOW_HOME_SERVICE_BRANCH
                ? allBranches
                : allBranches.filter((b) => !isHomeServiceBranch(b));
              return (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <SectionLabel icon={MapPin} label="Choose Branch" />
                  <span className="text-[11px] text-muted-foreground">{visibleBranches.length} locations available</span>
                </div>
                <p className="text-xs text-muted-foreground -mt-2">
                  {SHOW_HOME_SERVICE_BRANCH
                    ? 'Select a spa branch or Home Service to view available treatments and experiences.'
                    : 'Select a spa branch to view available treatments and experiences.'}
                </p>

                {/* Selected Product Banner if Physical */}
                {isPhysical && selectedProduct && (
                  <div
                    className="rounded-2xl border p-3 flex items-center justify-between gap-3 shadow-xs"
                    style={{ borderColor: B.linen, background: B.cardBg }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-12 w-12 rounded-xl overflow-hidden bg-muted shrink-0 border" style={{ borderColor: B.linen }}>
                        {selectedProduct.image ? (
                          <img src={selectedProduct.image} alt={selectedProduct.name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="h-full w-full grid place-items-center text-muted-foreground">
                            <Package className="h-5 w-5" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase font-bold tracking-wider block" style={{ color: B.textMuted }}>
                          Selected Packaging
                        </span>
                        <h4 className="text-xs font-bold truncate" style={{ color: B.textMain }}>
                          {selectedProduct.name}
                        </h4>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-extrabold" style={{ color: B.espresso }}>
                        {fmtPrice(selectedProduct.price, selectedProduct.currency || 'KWD')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setStep(productStepNumber)}
                        className="text-xs font-bold underline hover:opacity-80 cursor-pointer"
                        style={{ color: B.espresso }}
                      >
                        Change
                      </button>
                    </div>
                  </div>
                )}

                {branchesLoading && (
                  <div className="flex flex-col items-center justify-center py-12 gap-3">
                    <Loader2 className="h-8 w-8 animate-spin" style={{ color: B.espresso }} />
                    <p className="text-xs text-muted-foreground">Loading active branches…</p>
                  </div>
                )}

                {branchesError && (
                  <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
                    <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                    <p className="text-xs text-destructive">{branchesError}</p>
                  </div>
                )}

                {!branchesLoading && visibleBranches.length === 0 && !branchesError && (
                  <p className="text-xs text-muted-foreground py-6 text-center">No branches available.</p>
                )}

                {!branchesLoading && visibleBranches.length > 0 && (
                  <div className={cn(
                    'grid gap-3',
                    SHOW_HOME_SERVICE_BRANCH
                      ? 'grid-cols-2 sm:grid-cols-4 md:grid-cols-4'
                      : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-3'
                  )}>
                    {visibleBranches.map((br) => {
                      const isSel = String(selectedBranch?.branch_id || selectedBranch?.id || '') === String(br.branch_id || br.id || '');
                      const isHome = isHomeServiceBranch(br);
                      return (
                        <button
                          key={String(br.branch_id || br.id)}
                          type="button"
                          onClick={() => handleSelectBranchInStep(br)}
                          className={cn(
                            'group relative flex flex-col justify-between rounded-2xl border-2 p-3.5 text-left transition-all duration-200 cursor-pointer min-h-[125px] sm:min-h-[135px]',
                            isSel ? 'shadow-md scale-[1.01]' : 'hover:border-border hover:shadow-xs'
                          )}
                          style={{
                            borderColor: isSel ? B.espresso : B.linen,
                            background: isSel ? '#ffffff' : B.cardBg,
                          }}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <div
                                className="w-8 h-8 rounded-xl grid place-items-center transition-colors"
                                style={{
                                  background: isSel ? B.espresso : B.pillBg,
                                  color: isSel ? '#ffffff' : B.espresso,
                                }}
                              >
                                {isHome ? <Home className="w-4 h-4" /> : <Store className="w-4 h-4" />}
                              </div>
                              {isSel && (
                                <div
                                  className="w-5 h-5 rounded-full grid place-items-center text-white"
                                  style={{ background: B.espresso }}
                                >
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </div>
                              )}
                            </div>

                            <h4 className="text-xs sm:text-sm font-bold leading-snug line-clamp-2" style={{ color: B.textMain }}>
                              {br.name}
                            </h4>
                            <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: B.textMuted }}>
                              {br.city || (isHome ? 'Client Location' : 'Kuwait')}
                            </p>
                          </div>

                          <div className="mt-3 pt-2 border-t flex items-center justify-between" style={{ borderColor: B.lineMuted }}>
                            <span className="text-[10px] font-semibold" style={{ color: B.textMuted }}>
                              {isHome ? 'On-site' : 'Spa Center'}
                            </span>
                            <span className="text-[10px] font-bold underline group-hover:opacity-80" style={{ color: B.espresso }}>
                              Select →
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              );
            })()}

            {/* ══ STEP (SERVICE & ROOM): Requirement 1.iii ══ */}
            {step === serviceStepNumber && (
              <div className="space-y-6">
                {/* Selected Branch Banner */}
                {selectedBranch && (
                  <div
                    className="rounded-2xl border p-3 sm:p-4 flex items-center justify-between gap-3 shadow-xs"
                    style={{ borderColor: B.linen, background: B.cardBg }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl grid place-items-center shrink-0"
                        style={{ background: B.pillBg, color: B.espresso }}
                      >
                        {isHomeServiceBranch(selectedBranch) ? <Home className="w-4 h-4" /> : <Store className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase font-bold tracking-wider block" style={{ color: B.textMuted }}>
                          Selected Branch
                        </span>
                        <h4 className="text-xs sm:text-sm font-bold truncate" style={{ color: B.textMain }}>
                          {selectedBranch.name}
                          {selectedBranch.city && (
                            <span className="text-[11px] font-normal text-muted-foreground ms-1.5">({selectedBranch.city})</span>
                          )}
                        </h4>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(branchStepNumber)}
                      className="text-xs font-semibold hover:underline shrink-0 cursor-pointer"
                      style={{ color: B.espresso }}
                    >
                      Change Branch
                    </button>
                  </div>
                )}

                {/* Service Selection */}
                <div>
                  <SectionLabel icon={Scissors} label="Services" />
                  <MultiSelectDrop<SlimService>
                    items={availableServices}
                    selectedIds={[...(selectedService ? [selectedService.id] : []), ...extraServices.map((x) => x.id)]}
                    getId={(x) => String(x.id)}
                    search={serviceSearch}
                    onSearch={setServiceSearch}
                    onToggle={handleServiceToggle}
                    getDisabledReason={(x) => {
                      // A package must stand alone: never combined with other services or packages
                      const isPkg = (v: SlimService) =>
                        v.is_packaged_services === true || String(v.is_packaged_services).toLowerCase() === 'true';
                      const selIds = new Set([...(selectedService ? [String(selectedService.id)] : []), ...extraServices.map((e) => String(e.id))]);
                      if (selIds.has(String(x.id)) || selIds.size === 0) return null;
                      const sel = services.filter((v) => selIds.has(String(v.id)));
                      if (isPkg(x)) return 'A package must be booked on its own';
                      if (sel.some(isPkg)) return 'Not available while a package is selected';
                      return null;
                    }}
                    placeholder="Search and select one or more spa services…"
                    loading={servicesLoading}
                    icon={Scissors}
                    renderItem={(x, checked) => {
                      const isHome = isHomeServiceBranch(selectedBranch);
                      const svcPrice = isHome && x.home_service_price != null ? x.home_service_price : (x.base_price || x.price);
                      return (
                        <div className="flex items-center gap-3 px-3 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold truncate">{x.name}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {[
                                x.duration_minutes ? `${x.duration_minutes} min` : '',
                                svcPrice ? `${svcPrice} ${x.currency || 'KWD'}` : '',
                                isHome ? 'Home Service Price' : '',
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </p>
                          </div>
                          {checked && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                        </div>
                      );
                    }}
                  />
                  {availableServices.length === 0 && !servicesLoading && (
                    <p className="mt-2 text-xs text-muted-foreground italic">
                      No services available for {selectedBranch?.name || 'this branch'}. Please change the branch to explore other services.
                    </p>
                  )}
                  {selectedService && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[selectedService, ...extraServices].map((x, i) => (
                        <span
                          key={x.id}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold"
                          style={{ background: B.pillBg, color: B.espresso }}
                        >
                          {i + 1}. {x.name}
                          <button type="button" onClick={() => handleServiceToggle(x)} aria-label={`Remove ${x.name}`}>
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {detailLoading && (
                  <div className="flex items-center gap-2 text-sm" style={{ color: B.textMuted }}>
                    <Loader2 className="h-4 w-4 animate-spin" style={{ color: B.espresso }} />
                    Loading service details & arrangements…
                  </div>
                )}

                {detailError && (
                  <div
                    className="flex items-center gap-2 rounded-xl border px-4 py-2.5"
                    style={{ borderColor: B.errorBorder, background: B.errorBg }}
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                    <p className="text-xs text-red-600">{detailError}</p>
                  </div>
                )}

                {/* Per-Service Configuration: Room / Arrangement (sorted by order), Extra Time & Add-ons */}
                {selectedService && selectedBranch && !detailLoading && (
                  <div className="space-y-4">
                    {/* ── Primary Service (1) ── */}
                    <div
                      className="rounded-2xl border p-4 space-y-4"
                      style={{ borderColor: B.linen, background: B.cardBg }}
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: B.lineMuted }}>
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold truncate" style={{ color: B.textMain }}>
                            1. {selectedService.name}
                          </p>
                          {!isHome && selectedArrangt && (
                            <p className="text-[11px] font-semibold mt-0.5" style={{ color: B.textMuted }}>
                              Room: {getArrangementLabel(selectedArrangt)}
                            </p>
                          )}
                        </div>
                        <span className="text-xs font-extrabold shrink-0" style={{ color: B.espresso }}>
                          {fmtPrice((arrangPrice || basePrice) + extraTimePrice, currency)} • {(baseDuration || 60) + extraTime} min
                        </span>
                      </div>

                      {/* Room / Arrangements for Primary Service (Spa branches only, sorted by sort_order) */}
                      {!isHome && (
                        <div className="min-w-0">
                          <div className="flex items-center justify-between mb-2">
                            <SectionLabel icon={Gift} label="Room / Arrangement" />
                            <span className="text-[10px]" style={{ color: B.textMuted }}>
                              {arrangementGroups.length} option{arrangementGroups.length !== 1 ? 's' : ''}
                            </span>
                          </div>
                          {arrangementGroups.length > 0 ? (
                            <div
                              className="overflow-x-auto"
                              style={{ scrollbarWidth: 'thin', scrollbarColor: `${B.linen} transparent` }}
                            >
                              <div className="flex gap-3 pb-2" style={{ width: 'max-content' }}>
                                {arrangementGroups.map(({ key, list }, idx) => {
                                  const first = list[0];
                                  const inGroup = selectedArrangt ? list.some((a) => a.id === selectedArrangt.id) : false;
                                  const cardArr: Arrangement =
                                    list.length > 1
                                      ? {
                                          ...first,
                                          arrangement_name: key.startsWith('id:')
                                            ? getArrangementLabel(first)
                                            : key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
                                        }
                                      : { ...first, arrangement_name: getArrangementLabel(first) };
                                  return (
                                    <ArrangementCard
                                      key={key}
                                      arr={cardArr}
                                      active={inGroup}
                                      onSelect={() => {
                                        if (inGroup) return;
                                        setSelectedArrangt(first);
                                        setSelectedAddons([]);
                                      }}
                                      index={idx}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-muted-foreground italic">
                              No rooms / arrangements available for this service in {selectedBranch.name}.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Extra Time for Primary Service */}
                      {hasExtraTime && (
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <Timer className="h-4 w-4 text-muted-foreground/80 shrink-0" />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                              Extra time
                            </span>
                            <span className="text-[11px] text-muted-foreground/75">
                              ({svcExtraPrice.toFixed(3)} {currency} / {svcExtraMinutes} min)
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-3">
                            {[0, 30, 60].map((mins) => {
                              const active = extraTime === mins;
                              const p = calcExtraPrice(mins);
                              return (
                                <button
                                  key={mins}
                                  type="button"
                                  onClick={() => setExtraTime(mins)}
                                  className={cn(
                                    'flex flex-col items-center justify-center rounded-2xl border py-2.5 px-3 text-center transition cursor-pointer',
                                    active
                                      ? 'border-[#7C3AED] bg-[#F5F3FF] text-[#7C3AED] ring-1 ring-[#7C3AED]/25 shadow-xs'
                                      : 'border-border/80 bg-card hover:bg-muted/30 text-foreground'
                                  )}
                                >
                                  <span className="text-sm font-extrabold">
                                    {mins === 0 ? 'None' : `+${mins} min`}
                                  </span>
                                  {mins > 0 && p > 0 && (
                                    <span className="text-[10px] font-semibold opacity-75 mt-0.5">
                                      +{p.toFixed(3)} {currency}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* ── Additional Services (2, 3, ...) ── */}
                    {extraBreakdown.map((e, idx) => {
                      const sel = extraSel[e.svc.id] ?? { addons: [], extraTime: 0, arrangement: e.arrangement };
                      const isSvcLoading = Boolean(extraLoading[e.svc.id] || !e.detail);
                      return (
                        <div
                          key={e.svc.id}
                          className="rounded-2xl border p-4 space-y-4"
                          style={{ borderColor: B.linen, background: B.cardBg }}
                        >
                          <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: B.lineMuted }}>
                            <div className="min-w-0">
                              <p className="text-sm font-extrabold truncate" style={{ color: B.textMain }}>
                                {idx + 2}. {e.svc.name}
                              </p>
                              {!isHome && e.arrangement && (
                                <p className="text-[11px] font-semibold mt-0.5" style={{ color: B.textMuted }}>
                                  Room: {getArrangementLabel(e.arrangement)}
                                </p>
                              )}
                            </div>
                            <span className="text-xs font-extrabold shrink-0" style={{ color: B.espresso }}>
                              {fmtPrice(e.total, currency)} • {e.duration} min
                            </span>
                          </div>

                          {isSvcLoading ? (
                            <div className="flex items-center gap-2 text-xs py-2" style={{ color: B.textMuted }}>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: B.espresso }} />
                              Loading rooms & options for {e.svc.name}…
                            </div>
                          ) : (
                            <>
                              {/* Room / Arrangements for this service (sorted by sort_order) */}
                              {!isHome && (
                                <div className="min-w-0">
                                  <div className="flex items-center justify-between mb-2">
                                    <SectionLabel icon={Gift} label="Room / Arrangement" />
                                    <span className="text-[10px]" style={{ color: B.textMuted }}>
                                      {e.arrangementGroups.length} option{e.arrangementGroups.length !== 1 ? 's' : ''}
                                    </span>
                                  </div>
                                  {e.arrangementGroups.length > 0 ? (
                                    <div
                                      className="overflow-x-auto"
                                      style={{ scrollbarWidth: 'thin', scrollbarColor: `${B.linen} transparent` }}
                                    >
                                      <div className="flex gap-3 pb-2" style={{ width: 'max-content' }}>
                                        {e.arrangementGroups.map(({ key, list }, gIdx) => {
                                          const first = list[0];
                                          const inGroup = e.arrangement
                                            ? list.some((a) => a.id === e.arrangement?.id)
                                            : false;
                                          const cardArr: Arrangement =
                                            list.length > 1
                                              ? {
                                                  ...first,
                                                  arrangement_name: key.startsWith('id:')
                                                    ? getArrangementLabel(first)
                                                    : key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
                                                }
                                              : { ...first, arrangement_name: getArrangementLabel(first) };
                                          return (
                                            <ArrangementCard
                                              key={key}
                                              arr={cardArr}
                                              active={inGroup}
                                              onSelect={() => {
                                                if (inGroup) return;
                                                setExtraSel((m) => ({
                                                  ...m,
                                                  [e.svc.id]: {
                                                    ...(m[e.svc.id] ?? { addons: [], extraTime: 0, arrangement: null }),
                                                    arrangement: first,
                                                    addons: [],
                                                  },
                                                }));
                                              }}
                                              index={gIdx}
                                            />
                                          );
                                        })}
                                      </div>
                                    </div>
                                  ) : (
                                    <p className="text-xs text-muted-foreground italic">
                                      No rooms / arrangements available for this service in {selectedBranch.name}.
                                    </p>
                                  )}
                                </div>
                              )}

                              {/* Extra Time for this service */}
                              {e.rates.has && (
                                <div>
                                  <div className="flex items-center gap-2 mb-2">
                                    <Timer className="h-4 w-4 text-muted-foreground/80 shrink-0" />
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                      Extra time
                                    </span>
                                    <span className="text-[11px] text-muted-foreground/75">
                                      ({e.rates.price.toFixed(3)} {currency} / {e.rates.mins} min)
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-3 gap-3">
                                    {[0, 30, 60].map((mins) => {
                                      const active = sel.extraTime === mins;
                                      const p =
                                        mins > 0
                                          ? parseFloat(((mins / e.rates.mins) * e.rates.price).toFixed(3))
                                          : 0;
                                      return (
                                        <button
                                          key={mins}
                                          type="button"
                                          onClick={() =>
                                            setExtraSel((m) => ({
                                              ...m,
                                              [e.svc.id]: {
                                                ...(m[e.svc.id] ?? {
                                                  addons: [],
                                                  extraTime: 0,
                                                  arrangement: e.arrangement,
                                                }),
                                                extraTime: mins,
                                              },
                                            }))
                                          }
                                          className={cn(
                                            'flex flex-col items-center justify-center rounded-2xl border py-2.5 px-3 text-center transition cursor-pointer',
                                            active
                                              ? 'border-[#7C3AED] bg-[#F5F3FF] text-[#7C3AED] ring-1 ring-[#7C3AED]/25 shadow-xs'
                                              : 'border-border/80 bg-card hover:bg-muted/30 text-foreground'
                                          )}
                                        >
                                          <span className="text-sm font-extrabold">
                                            {mins === 0 ? 'None' : `+${mins} min`}
                                          </span>
                                          {mins > 0 && p > 0 && (
                                            <span className="text-[10px] font-semibold opacity-75 mt-0.5">
                                              +{p.toFixed(3)} {currency}
                                            </span>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}

                    {/* ── Separate Add-ons Section (shown once for the entire gift voucher) ── */}
                    {!isPackagedService &&
                      (isHome || selectedArrangt || extraBreakdown.some((e) => Boolean(e.arrangement))) &&
                      addons.length > 0 && (
                        <div
                          className="rounded-2xl border p-4 space-y-3"
                          style={{ borderColor: B.linen, background: B.cardBg }}
                        >
                          <div className="flex items-center justify-between">
                            <SectionLabel icon={Package} label="Add-ons (optional)" />
                            {selectedAddons.length > 0 && (
                              <span className="text-xs font-extrabold" style={{ color: B.espresso }}>
                                {selectedAddons.length} selected • +{fmtPrice(addonPrice, currency)}
                              </span>
                            )}
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {addons.map((addon) => (
                              <AddonCheckbox
                                key={addon.id}
                                addon={addon}
                                checked={selectedAddons.some((a) => a.id === addon.id)}
                                onChange={(checked) => toggleAddon(addon, checked)}
                                currency={currency}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                  </div>
                )}
              </div>
            )}

            {/* ══ STEP (RECIPIENTS): Requirement 1.iv ══ */}
            {step === recipientStepNumber && (
              <div className="space-y-5">
                <SectionLabel icon={User} label="Recipient Details" />

                {/* Recipient Input Fields */}
                <div className="rounded-2xl border p-4 space-y-3" style={{ borderColor: B.linen, background: B.cardBg }}>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: B.textMuted }}>
                      To <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5" style={{ borderColor: B.linen }}>
                      <User className="h-4 w-4 text-muted-foreground shrink-0" />
                      <input
                        type="text"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="Recipient full name"
                        className="flex-1 bg-transparent text-sm outline-none font-medium"
                      />
                    </div>
                  </div>

                  {/* Or pick from customer DB for recipient */}
                  <div className="pt-2 border-t" style={{ borderColor: B.lineMuted }}>
                    <CustomerPicker
                      label="Or pick from customer database"
                      value={recipient}
                      onSelect={(c) => handleSelectRecipient(c)}
                      onClear={() => {
                        setRecipient(null);
                        setRecipientName('');
                        setRecipientPhone('');
                        setRecipientEmail('');
                      }}
                      onCreateNew={() => {
                        setCreateForRole('recipient');
                        setShowCreateCustomer(true);
                      }}
                      authHeader={authHeader}
                      injectedCustomer={injectedCustomer}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: B.textMuted }}>
                      From
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5" style={{ borderColor: B.linen }}>
                      <User className="h-4 w-4 text-muted-foreground shrink-0" />
                      <input
                        type="text"
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="Sender name"
                        className="flex-1 bg-transparent text-sm outline-none font-medium"
                      />
                    </div>
                  </div>

                  {/* Or pick from customer DB */}
                  <div className="pt-2 border-t" style={{ borderColor: B.lineMuted }}>
                    <CustomerPicker
                      label="Or pick from customer database"
                      value={sender}
                      onSelect={(c) => {
                        if (c) {
                          handleSelectSender(c);
                        } else {
                          setSender(null);
                          setSenderName('');
                          setSenderPhone('');
                          setSenderCountryCode('+965');
                        }
                      }}
                      onClear={() => {
                        setSender(null);
                        setSenderName('');
                        setSenderPhone('');
                        setSenderCountryCode('+965');
                      }}
                      onCreateNew={() => {
                        setCreateForRole('sender');
                        setShowCreateCustomer(true);
                      }}
                      authHeader={authHeader}
                      injectedCustomer={injectedCustomer}
                    />
                  </div>
                </div>

                {/* Gift Message */}
                <div>
                  <SectionLabel icon={MessageSquare} label="Gift Message (Optional)" />
                  <textarea
                    rows={3}
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value)}
                    placeholder="Write a warm, personalized greeting for the recipient…"
                    className="w-full rounded-2xl border p-3.5 text-sm outline-none transition focus:border-primary"
                    style={{ borderColor: B.linen, background: B.cardBg, color: B.textMain }}
                  />
                </div>

                {/* Delivery Timing (Instant vs Scheduled) */}
                <div className="space-y-3">
                  <SectionLabel icon={Clock} label="Delivery Timing" />
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('on_activation')}
                      className={cn(
                        'flex items-center gap-3 p-3.5 rounded-2xl border text-left transition cursor-pointer',
                        deliveryMode === 'on_activation'
                          ? 'border-[#543c30] bg-[#faf7f5] shadow-xs'
                          : 'border-border bg-white hover:border-muted-foreground/30'
                      )}
                    >
                      <span
                        className={cn(
                          'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                          deliveryMode === 'on_activation' ? 'border-[#543c30] bg-[#543c30]' : 'border-muted-foreground/40'
                        )}
                      >
                        {deliveryMode === 'on_activation' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <div>
                        <span className="text-xs font-bold block" style={{ color: B.textMain }}>
                          Instant Delivery
                        </span>
                        <span className="text-[11px] text-muted-foreground block">
                          Dispatched upon payment
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDeliveryMode('scheduled');
                        if (!scheduledDeliveryDate) {
                          const tmrw = new Date();
                          tmrw.setDate(tmrw.getDate() + 1);
                          setScheduledDeliveryDate(tmrw.toISOString().split('T')[0]);
                        }
                      }}
                      className={cn(
                        'flex items-center gap-3 p-3.5 rounded-2xl border text-left transition cursor-pointer',
                        deliveryMode === 'scheduled'
                          ? 'border-[#543c30] bg-[#faf7f5] shadow-xs'
                          : 'border-border bg-white hover:border-muted-foreground/30'
                      )}
                    >
                      <span
                        className={cn(
                          'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                          deliveryMode === 'scheduled' ? 'border-[#543c30] bg-[#543c30]' : 'border-muted-foreground/40'
                        )}
                      >
                        {deliveryMode === 'scheduled' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <div>
                        <span className="text-xs font-bold block" style={{ color: B.textMain }}>
                          Schedule Delivery
                        </span>
                        <span className="text-[11px] text-muted-foreground block">
                          Deliver on a future date
                        </span>
                      </div>
                    </button>
                  </div>

                  {deliveryMode === 'scheduled' && (
                    <div
                      className="p-3.5 rounded-2xl border space-y-3"
                      style={{ borderColor: B.linen, background: B.pillBg }}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: B.textMain }}>
                        <Calendar className="h-3.5 w-3.5 text-primary" />
                        <span>Kuwait Time (Asia/Kuwait)</span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                            Delivery Date:
                          </label>
                          <input
                            type="date"
                            min={new Date().toISOString().split('T')[0]}
                            max={new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
                            value={scheduledDeliveryDate}
                            onChange={(e) => setScheduledDeliveryDate(e.target.value)}
                            className="w-full h-9 rounded-xl border bg-background px-3 text-xs outline-none focus:border-primary"
                            style={{ borderColor: B.lineMuted }}
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                            Delivery Time:
                          </label>
                          <input
                            type="time"
                            value={scheduledDeliveryTime}
                            onChange={(e) => setScheduledDeliveryTime(e.target.value)}
                            className="w-full h-9 rounded-xl border bg-background px-3 text-xs outline-none focus:border-primary"
                            style={{ borderColor: B.lineMuted }}
                            required
                          />
                        </div>
                      </div>

                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        ✨ Status will be set to <strong>Scheduled</strong>. Recipient SMS is dispatched automatically at the chosen Kuwait time, activating the voucher with 60 days validity.
                      </p>
                    </div>
                  )}
                </div>

                {/* Order Summary Review Card */}
                <div className="rounded-2xl border p-4 space-y-2" style={{ borderColor: B.lineMuted, background: B.pillBg }}>
                  <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: B.textMuted }}>
                    Voucher Summary
                  </p>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Category:</span>
                      <span className="font-bold">{selectedCategory?.title}</span>
                    </div>
                    {isPhysical && selectedProduct && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Wellness Product:</span>
                        <span className="font-bold">{selectedProduct.name} ({fmtPrice(selectedProduct.price, currency)})</span>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">
                        {extraServices.length > 0 ? 'Spa Services:' : 'Spa Service:'}
                      </span>
                      <span className="font-bold text-right">
                        {[selectedService?.name, ...extraServices.map((x) => x.name)].filter(Boolean).join(' + ')}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">
                        {isHome ? 'Branch:' : extraServices.length > 0 ? 'Branch & Rooms:' : 'Branch & Room:'}
                      </span>
                      <span className="font-bold text-right">
                        {isHome
                          ? selectedBranch?.name
                          : extraServices.length > 0
                          ? `${selectedBranch?.name} • ${[
                              selectedArrangt ? `${selectedService?.name}: ${getArrangementLabel(selectedArrangt)}` : null,
                              ...extraBreakdown.map((e) =>
                                e.arrangement ? `${e.svc.name}: ${getArrangementLabel(e.arrangement)}` : null
                              ),
                            ]
                              .filter(Boolean)
                              .join(' | ')}`
                          : [selectedBranch?.name, selectedArrangt ? getArrangementLabel(selectedArrangt) : null]
                              .filter(Boolean)
                              .join(' • ')}
                      </span>
                    </div>
                    {deliveryMode === 'scheduled' && scheduledDeliveryDate && (
                      <div className="flex justify-between text-sky-800 dark:text-sky-300">
                        <span className="font-medium">Scheduled Delivery:</span>
                        <span className="font-bold">
                          {scheduledDeliveryDate} {scheduledDeliveryTime} (Kuwait)
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal:</span>
                      <span className="font-bold">{fmtPrice(subtotalPrice, currency)}</span>
                    </div>
                    {allowDiscount && (
                      <div className="pt-1">
                        <DiscountControl
                          idPrefix="voucher-discount"
                          subtotal={subtotalPrice}
                          currency={currency}
                          discount={discount}
                          onDiscountChange={setDiscount}
                          discountRequestedBy={discountRequestedBy}
                          onDiscountRequestedByChange={setDiscountRequestedBy}
                          hideItemBreakdown={Boolean(isPackagedService)}
                          previewItems={[
                            ...(selectedService
                              ? [{ label: selectedService.name, price: arrangPrice || basePrice }]
                              : []),
                            ...extraBreakdown.map((e) => ({
                              label: e.svc.name,
                              price: e.price,
                            })),
                            ...((isPackagedService ? [] : selectedAddons).map((a) => ({
                              label: `Add-on: ${a.name}`,
                              price: parseFloat(String(a.price ?? 0)) || 0,
                            }))),
                            ...extraBreakdown.flatMap((e) =>
                              e.addonsList.map((a) => ({
                                label: `Add-on: ${a.name}`,
                                price: parseFloat(String(a.price ?? 0)) || 0,
                              })),
                            ),
                            ...(extraTimePrice > 0
                              ? [{ label: `Extra Time (${selectedService?.name ?? 'Service'})`, price: extraTimePrice }]
                              : []),
                            ...extraBreakdown
                              .filter((e) => e.extraPrice > 0)
                              .map((e) => ({
                                label: `Extra Time (${e.svc.name})`,
                                price: e.extraPrice,
                              })),
                          ]}
                        />
                      </div>
                    )}
                    <div className="flex justify-between pt-1 border-t" style={{ borderColor: B.lineMuted }}>
                      <span className="font-extrabold text-sm" style={{ color: B.textMain }}>
                        Total Amount Due:
                      </span>
                      <span className="font-extrabold text-sm" style={{ color: B.espresso }}>
                        {fmtPrice(totalPrice, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ── Footer Navigation ── */}
          <div className="shrink-0" style={{ borderTop: `1px solid ${B.lineMuted}`, background: B.bg }}>
            {/* Price bar if service chosen */}
            {selectedService && (
              <div className="flex items-center gap-4 px-6 py-2.5" style={{ borderBottom: `1px solid ${B.lineMuted}` }}>
                <div className="flex items-center gap-1.5">
                  <Timer className="h-3.5 w-3.5" style={{ color: B.textMuted }} />
                  <span className="text-[11px]" style={{ color: B.textMuted }}>Duration:</span>
                  <span className="text-xs font-extrabold" style={{ color: B.textMain }}>{totalDuration} min</span>
                </div>
                <div className="h-3 w-px" style={{ background: B.linen }} />
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px]" style={{ color: B.textMuted }}>Total:</span>
                  <span className="text-xs font-extrabold" style={{ color: B.espresso }}>
                    {fmtPrice(totalPrice, currency)}
                  </span>
                </div>
              </div>
            )}

            {/* Buttons */}
            <div className="flex items-center gap-3 px-6 py-4">
              {step > 1 && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition cursor-pointer"
                  style={{ borderColor: B.linen, background: B.cardBg, color: B.textMain }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Back
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border px-4 py-2 text-xs font-semibold transition cursor-pointer"
                style={{ borderColor: B.linen, background: B.cardBg, color: B.textMain }}
              >
                Cancel
              </button>

              <div className="flex-1" />

              {/* Step 1 button */}
              {step === 1 && (
                <button
                  type="button"
                  disabled={!stepCategoryValid}
                  onClick={handleNextFromCategory}
                  className="flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98] cursor-pointer"
                  style={{
                    background: stepCategoryValid ? B.espresso : B.linen,
                    color: stepCategoryValid ? '#fff' : B.textMuted,
                  }}
                >
                  Next: {isPhysical ? 'Choose Product' : 'Choose Branch'} <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}

              {/* Step 2 (Product) button */}
              {step === 2 && isPhysical && (
                <button
                  type="button"
                  disabled={!stepProductValid}
                  onClick={handleNextFromProduct}
                  className="flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98] cursor-pointer"
                  style={{
                    background: stepProductValid ? B.espresso : B.linen,
                    color: stepProductValid ? '#fff' : B.textMuted,
                  }}
                >
                  Next: Choose Branch <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}

              {/* Branch Step button */}
              {step === branchStepNumber && (
                <button
                  type="button"
                  disabled={!selectedBranch}
                  onClick={handleNextFromBranch}
                  className="flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98] cursor-pointer"
                  style={{
                    background: selectedBranch ? B.espresso : B.linen,
                    color: selectedBranch ? '#fff' : B.textMuted,
                  }}
                >
                  Next: Choose Service <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}

              {/* Service Step button */}
              {step === serviceStepNumber && (
                <button
                  type="button"
                  disabled={!stepServiceValid}
                  onClick={handleNextFromService}
                  className="flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98] cursor-pointer"
                  style={{
                    background: stepServiceValid ? B.espresso : B.linen,
                    color: stepServiceValid ? '#fff' : B.textMuted,
                  }}
                >
                  Next: Recipients <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}

              {/* Recipient Step button: MAKE PAYMENT (Requirement 1.iv & 1.v) */}
              {step === recipientStepNumber && (
                <button
                  type="button"
                  disabled={!stepRecipientValid}
                  onClick={() => {
                    setPaymentSubmitError(null);
                    setShowMakePaymentModal(true);
                  }}
                  className="flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98] cursor-pointer"
                  style={{
                    background: stepRecipientValid ? B.success : B.linen,
                    color: stepRecipientValid ? '#fff' : B.textMuted,
                  }}
                >
                  <CreditCard className="h-4 w-4" />
                  Make Payment
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Make Payment Modal (Step 1: Select Payment Provider -> Step 2: Make Payment Now) ── */}
      {showMakePaymentModal && (
        <MakePaymentModal
          isOpen={showMakePaymentModal}
          onClose={() => {
            setShowMakePaymentModal(false);
            if (createdVoucher) {
              onSuccess?.();
              onClose();
            }
          }}
          targetType="gift_voucher"
          targetId={createdVoucher?.id}
          targetNumber={createdVoucher?.voucher_number}
          targetLabel="Voucher No:"
          amount={totalPrice.toFixed(3)}
          currency={currency}
          allowSplitPayment={true}
          customerName={resolvedSenderName || recipientName.trim()}
          customerPhone={computedSenderPhone || computedRecipientPhone}
          onBeforeNext={handleCreateVoucherForPaymentLink}
          onPaymentSuccess={() => {
            onSuccess?.();
          }}
          onSuccess={() => {
            onSuccess?.();
            onClose();
          }}
        />
      )}

      {/* Quick-add Customer Modal */}
      {showCreateCustomer && (
        <CreateCustomerModal
          authHeader={authHeader}
          initialCountryCode={createForRole === 'sender' ? senderCountryCode : recipientCountryCode}
          onCreated={(created: CreatedCustomer) => {
            const id = String(created.id);
            const fullName = created.full_name || [created.first_name, created.last_name].filter(Boolean).join(' ');
            const asCustomer: Customer = {
              id,
              name: fullName,
              customer_name: fullName,
              first_name: created.first_name ?? '',
              last_name: created.last_name ?? '',
              phone_number: created.phone_number,
              phone: created.phone_number,
              email: created.email,
              avatar: created.avatar as string | undefined,
            };
            setInjectedCustomer(asCustomer);
            if (createForRole === 'sender') handleSelectSender(asCustomer);
            if (createForRole === 'recipient') handleSelectRecipient(asCustomer);
          }}
          onClose={() => setShowCreateCustomer(false)}
        />
      )}

      {/* Formatted Error Alert Popup */}
      <BookingErrorAlertModal
        error={paymentSubmitError}
        onClose={() => setPaymentSubmitError(null)}
        titleOverride="Gift Voucher Error"
      />
    </>
  );
}
