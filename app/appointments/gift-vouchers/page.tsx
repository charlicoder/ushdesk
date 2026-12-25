'use client';

import { DEFAULT_TIMEZONE as KUWAIT_TZ, toZonedIsoFromLocal, kuwaitDateString, kuwaitDatePlusDays } from '@/lib/datetime';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Gift, Loader2, AlertCircle, RefreshCw, ExternalLink, Eye,
  X, CheckCircle2, Clock, XCircle, ChevronDown, ChevronLeft, ChevronRight,
  ChevronsLeft, ChevronsRight,
  User, Scissors, MapPin, Timer, Package, CreditCard,
  MessageSquare, Hash, Building2, Building, Smartphone, Truck, Phone, Mail, Calendar, CalendarDays,
  Sparkles, Star, Search, ArrowRight, Share2, Check, Copy, MessageCircle,
  KeyRound, Globe, Send, QrCode, FileText, ShieldCheck, Receipt,
  Trash2, Edit3, Pencil, SlidersHorizontal, Filter, History, UserCheck, FileSpreadsheet,
  Printer, Download, CheckSquare, Square, TrendingUp, Link2, Ban,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { DashboardShell } from '@/components/dashboard/shell';
import { useAppSelector } from '@/store/hooks';
import { cn } from '@/lib/utils';
import { authedFetch } from '@/lib/authedFetch';
import { CreateVoucherModal } from '@/components/bookings/CreateVoucherModal';
import { RescheduleBookingModal } from '@/components/bookings/RescheduleBookingModal';
import { RedeemVoucherModal } from '@/components/bookings/RedeemVoucherModal';
import { MyReferralLinkButton } from '@/components/bookings/MyReferralLinkButton';
import { MakePaymentModal } from '@/components/bookings/MakePaymentModal';
import { MultiSelectDrop } from '@/components/bookings/MultiSelectDrop';
import { InvoiceDetailModal } from '@/components/bookings/InvoiceDetailModal';
import { VoucherCancellationModal } from '@/components/bookings/VoucherCancellationModal';
import { paymentLinksApi, whatsappShareUrl, smsShareUrl, sendPaymentLinkSms, type PaymentLink } from '@/lib/paymentLinks';
import { usePermissions } from '@/hooks/use-permissions';
import { extractRoleCandidates } from '@/lib/permissions';
import { getAssignedBranchId, getAssignedBranchName } from '@/lib/branchScope';
import { normalizeBranchName } from '@/lib/branches';
import { VoucherSalesReportModal, type VoucherSalesPeriod } from '@/components/bookings/VoucherSalesReportModal';
import {
  DateRangeFilter,
  DateFilterActiveBadge,
  type DateFilterType,
  type DateRange,
  matchesDateRange,
} from '@/components/dashboard/date-range-filter';
import {
  fetchAllVoucherRows,
  fetchVoucherCreators,
  fetchVoucherFull,
  fetchVoucherPage,
  fetchVoucherStats,
  invalidateVoucherCaches,
  peekVoucherFull,
  prefetchVoucherPages,
  type VoucherCreator,
  type VoucherListFilters,
  type VoucherStats,
} from '@/lib/giftVoucherApi';

function getPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 3) return [1, 2, 3, 4, 'ellipsis', total];
  if (current >= total - 2) return [1, 'ellipsis', total - 3, total - 2, total - 1, total];
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', total];
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface ServiceType {
  id: string;
  name: string;
}

interface ServiceData {
  name: string;
  image: string | null;
  currency: string;
  base_price?: string | number;
  price?: string | number;
  service_types: ServiceType[];
  duration_minutes: number;
}

interface BranchData {
  name: string;
  branch_id: string;
}

interface ArrangementData {
  image: string | null;
  price: string | null;
  currency: string;
  arrangement_name: string;
  arrangement_type: string;
}

interface Addon {
  id: string;
  name: string;
  price: string;
  currency: string;
  description: string;
  duration_minutes: number;
}

interface PersonDetails {
  name: string;
  email?: string;
  phone_number?: string;
}

interface BookingData {
  id?: string;
  booking_number?: string;
  booking_no?: string;
  status?: string;
  appointment_date?: string;
  appointment_time?: string;
  appointment_start?: string;
  appointment_end?: string;
  duration_minutes?: number;
  total_duration?: number;
  customer_id?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_data?: {
    name?: string;
    phone_number?: string;
    email?: string;
    [key: string]: any;
  };
  therapist_id?: string;
  therapist_name?: string;
  therapist_data?: {
    name?: string;
    first_name?: string;
    last_name?: string;
    full_name?: string;
    therapist_name?: string;
    [key: string]: any;
  };
  secondary_therapist_id?: string;
  secondary_therapist_name?: string;
  secondary_therapist_data?: {
    name?: string;
    first_name?: string;
    last_name?: string;
    full_name?: string;
    therapist_name?: string;
    [key: string]: any;
  };
  therapist_ids?: string[];
  branch_name?: string;
  branch_data?: {
    name?: string;
    [key: string]: any;
  };
  arrangement_name?: string;
  arrangement_type?: string;
  service_arrangement_data?: {
    arrangement_name?: string;
    arrangement_type?: string;
    [key: string]: any;
  };
  created_at?: string;
  [key: string]: any;
}

interface PaymentTransaction {
  PaymentGateway: string;
  TransactionStatus: string;
  TrackId: string;
  TransactionDate: string;
  TransationValue: string;
  Currency: string;
  AuthorizationId: string;
}

interface PaymentData {
  data?: {
    InvoiceId?: number;
    InvoiceStatus?: string;
    InvoiceValue?: number;
    CustomerName?: string;
    InvoiceTransactions?: PaymentTransaction[];
    ExpiryDate?: string;
  };
  isPaid?: boolean;
  status?: string;
  invoiceId?: string;
  paymentUrl?: string;
}

interface OrderedItem {
  sku?: string;
  name?: string;
  image?: string;
  price?: number | string;
  name_ar?: string;
  name_en?: string;
  currency?: string;
  quantity?: number;
  product_id?: string;
  total_price?: number | string;
}

interface DeliveryAddress {
  area?: string;
  city?: string;
  block?: string;
  street?: string;
  building?: string;
  floor?: string;
  apartment?: string;
  notes?: string;
  formatted?: string;
}

/** One gifted service of a (multi-service) voucher. Legacy vouchers expose a single entry. */
interface VoucherServiceEntry {
  service_id?: string | null;
  service_data?: ServiceData;
  service_arrangement_id?: string | null;
  service_arrangement_data?: any;
  addons?: Addon[];
  extra_time?: number | string | null;
  price_for_extra_time?: string | number | null;
  base_price?: string | number | null;
  price?: string | number | null;
}

interface Voucher {
  id: string;
  voucher_number?: string | null;
  invoice_number?: string | null;
  invoice_id?: string | null;
  service_id: string;
  service_data: ServiceData;
  services?: VoucherServiceEntry[];
  /** One record per booking created from this voucher (partial redemption history) */
  redemptions?: Array<{
    booking_id?: string | null;
    booking_number?: string | null;
    redeemed_at?: string | null;
    services?: Array<{ service_id?: string; service_name?: string | null; addon_ids?: string[]; extra_time?: number }>;
  }>;
  remaining_service_ids?: string[];
  branch_id: string;
  branch_data: BranchData;
  service_arrangement_id: string;
  service_arrangement_data: ArrangementData;
  addons: Addon[];
  extra_time: number;
  price_for_extra_time?: string | null;
  expire_date: string;
  status: string;
  sender_id: string;
  sender_details: PersonDetails;
  sender_data?: PersonDetails;
  recipient_phone: string;
  recipient_details: PersonDetails;
  recipient_data?: PersonDetails;
  created_by: string;
  created_by_name?: string | null;
  created_by_role?: string | null;
  created_by_user_data?: Record<string, any> | null;
  /** First time the voucher became ACTIVE (payment success) */
  activation_datetime?: string | null;
  /** Employee whose affiliate link (?ref=NNNN) generated this sale */
  referenced_by?: string | null;
  referenced_by_name?: string | null;
  referral_number?: string | null;
  total_duration: number;
  total_amount: string;
  discount?: string | number | null;
  discount_requested_by?: string | null;
  currency: string;
  gift_message: string;
  gift_template: string;
  gift_from?: string | null;
  gift_to?: string | null;
  secret_code: string;
  public_token: string;
  gift_category?: 'physical' | 'digital' | 'service' | string;
  digital_product_data?: any;
  ordered_items?: OrderedItem[] | null;
  delivery_status?: string | null;
  delivery_status_label?: string | null;
  delivery_address?: DeliveryAddress | null;
  redeemed_booking_id: string | null;
  redeemed_at: string | null;
  redeemed_by?: string | null;
  redeemed_by_data?: PersonDetails | null;
  booking_id: string | null;
  booking_data?: BookingData | null;
  payment_id: string | null;
  payment_number?: string | null;
  payment_data: PaymentData | null;
  payment_url: string | null;
  payment_provider?: string | null;
  payment_method?: string | null;
  payment_through?: string | null;
  delivery_mode?: string | null;
  scheduled_delivery_at?: string | null;
  delivery_schedule_name?: string | null;
  delivery_schedule_arn?: string | null;
  delivered_at?: string | null;
  delivery_result?: Record<string, any> | null;
  reschedule_count?: number;
  created_at: string;
  updated_at: string;
  update_history?: Array<Record<string, any>>;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function isRawUuid(val: string | null | undefined): boolean {
  if (!val || typeof val !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

function resolveVoucherCreator(
  voucher: Voucher,
  employeeMap?: Record<string, string>
): { name: string; role?: string } {
  // 1. Direct model properties
  if (voucher.created_by_name && voucher.created_by_name.trim() && !isRawUuid(voucher.created_by_name)) {
    const isOnline = ['ushweb', 'ushspa', 'online', 'app', 'web'].includes(
      String(voucher.payment_through || '').toLowerCase()
    );
    return {
      name: voucher.created_by_name.trim(),
      role: voucher.created_by_role || (isOnline ? 'Customer' : 'Staff'),
    };
  }

  // 2. User data snapshot
  if (voucher.created_by_user_data?.name && !isRawUuid(String(voucher.created_by_user_data.name))) {
    return {
      name: String(voucher.created_by_user_data.name).trim(),
      role: voucher.created_by_user_data.role || voucher.created_by_role || 'Staff',
    };
  }

  // 3. Employee map check (if created_by is a staff ID)
  if (voucher.created_by && employeeMap?.[voucher.created_by]) {
    return {
      name: employeeMap[voucher.created_by],
      role: voucher.created_by_role || 'Staff',
    };
  }

  // 4. Initial update history event
  if (Array.isArray(voucher.update_history) && voucher.update_history.length > 0) {
    const first = voucher.update_history[0];
    const firstAction = String(first?.action || '');
    if (firstAction === 'created' || firstAction === 'voucher_created') {
      const hName = first.changed_by_name || first.performed_by_name || first.user_data?.name;
      if (hName && typeof hName === 'string' && hName.trim() && !isRawUuid(hName)) {
        return {
          name: hName.trim(),
          role: first.changed_by_role || first.performed_by_role || first.user_data?.role || voucher.created_by_role,
        };
      }
    }
  }

  // 5. Online / Web purchases -> sender name
  const isOnline = ['ushweb', 'ushspa', 'online', 'app', 'web'].includes(
    String(voucher.payment_through || '').toLowerCase()
  );
  const senderName = voucher.sender_data?.name || voucher.sender_details?.name || voucher.gift_from;
  if (isOnline || !voucher.created_by) {
    if (senderName && senderName.trim()) {
      return { name: senderName.trim(), role: 'Customer' };
    }
    return { name: 'Online Customer', role: 'Customer' };
  }

  // 6. Fallback if created_by is an unrecognized UUID
  if (voucher.created_by && isRawUuid(voucher.created_by)) {
    if (senderName && senderName.trim()) {
      return { name: senderName.trim(), role: 'Customer' };
    }
    return { name: 'Staff Member', role: 'Staff' };
  }

  return { name: voucher.created_by || 'Staff', role: 'Staff' };
}

function resolveAuditLogActor(
  entry: Record<string, any>,
  voucher: Voucher,
  employeeMap?: Record<string, string>
): { name: string; role?: string } {
  const action = String(entry.action || '');
  const isCreated = action === 'created' || action === 'voucher_created';

  // 1. If explicit actor name stored in entry:
  let actorName =
    entry.changed_by_name ||
    entry.performed_by_name ||
    entry.actor_name ||
    entry.user_data?.name;

  let actorRole =
    entry.changed_by_role ||
    entry.performed_by_role ||
    entry.actor_role ||
    entry.user_data?.role;

  // 2. If it's the creation entry:
  if (isCreated) {
    if (!actorName || isRawUuid(String(actorName))) {
      const creator = resolveVoucherCreator(voucher, employeeMap);
      actorName = creator.name;
      actorRole = actorRole || creator.role;
    }
  }

  // 3. If actorName is missing or is raw UUID or literal 'staff':
  if (!actorName || actorName.toLowerCase() === 'staff' || isRawUuid(String(actorName))) {
    const rawId = String(entry.changed_by || entry.performed_by || entry.actor_id || entry.user || '');
    if (rawId && employeeMap?.[rawId]) {
      actorName = employeeMap[rawId];
      actorRole = actorRole || 'Staff';
    } else if (rawId && rawId === voucher.created_by) {
      const creator = resolveVoucherCreator(voucher, employeeMap);
      actorName = creator.name;
      actorRole = actorRole || creator.role;
    } else if (action === 'status_updated' && entry.new_status === 'active') {
      const isOnline = ['ushweb', 'ushspa', 'online', 'app', 'web'].includes(
        String(voucher.payment_through || '').toLowerCase()
      );
      if (isOnline) {
        actorName = 'Payment Gateway / Online';
        actorRole = actorRole || 'Payment';
      }
    } else if (action === 'details_updated' && entry.updated_fields?.includes?.('payment_id')) {
      actorName = 'Payment Gateway';
      actorRole = actorRole || 'Payment';
    }
  }

  if (!actorName || isRawUuid(String(actorName))) {
    actorName = 'Staff';
  }

  if (!actorRole) {
    if (actorName === 'Payment Gateway' || actorName.includes('Payment')) {
      actorRole = 'Payment';
    } else if (voucher.sender_data?.name && actorName === voucher.sender_data.name) {
      actorRole = 'Customer';
    } else {
      actorRole = 'Staff';
    }
  }

  return { name: actorName, role: actorRole };
}

function firstTruthy<T>(...vals: (T | null | undefined | '' | false | 0)[]): T | undefined {
  for (const v of vals) {
    if (v !== null && v !== undefined && v !== '' && (v as unknown) !== 'null' && (v as unknown) !== 'undefined') {
      return v as T;
    }
  }
  return undefined;
}

function fmtDate(raw: string | null | undefined): string {
  if (!raw) return '—';
  const cleanStr = String(raw).includes(' ') && !String(raw).includes('T') ? String(raw).replace(' ', 'T') : String(raw);
  const parseStr = cleanStr.includes('T') ? cleanStr : cleanStr + 'T00:00:00';
  const d = new Date(parseStr);
  if (isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-GB', { timeZone: KUWAIT_TZ, day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', { timeZone: KUWAIT_TZ,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { timeZone: KUWAIT_TZ, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}

function formatAmount(amount: string | number | null | undefined, currency = 'KWD'): string {
  if (amount === null || amount === undefined || amount === '') return '—';
  const val = typeof amount === 'number' ? amount : parseFloat(String(amount));
  if (isNaN(val)) return '—';
  return `${val.toFixed(3)} ${currency}`;
}

function formatAddressPreview(addr: DeliveryAddress | null | undefined): string {
  if (!addr) return '—';
  if (addr.formatted) return addr.formatted;
  const parts = [
    addr.area     && `Area: ${addr.area}`,
    addr.block    && `Block: ${addr.block}`,
    addr.street   && `Street: ${addr.street}`,
    addr.building && `Bldg: ${addr.building}`,
    addr.city     && addr.city,
  ].filter(Boolean);
  return parts.join(', ') || 'Address Provided';
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const timeMatch = String(iso).match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (timeMatch) {
    const h = parseInt(timeMatch[1], 10);
    const m = timeMatch[2];
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m} ${ampm}`;
  }
  const cleanIso = String(iso).includes(' ') && !String(iso).includes('T') ? String(iso).replace(' ', 'T') : String(iso);
  const d = new Date(cleanIso);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleTimeString('en-US', {
    timeZone: KUWAIT_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function initials(name: string | null | undefined): string {
  if (!name) return '?';
  return name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
}

function fmtMoney(amount: string, currency: string): string {
  const n = parseFloat(amount ?? '0');
  return `${isNaN(n) ? '0.000' : n.toFixed(3)} ${currency}`;
}

const GIFT_CATEGORY_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  physical: { label: 'Physical Gift', color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200 dark:border-rose-800', icon: Package },
  digital:  { label: 'Digital Gift',  color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800', icon: Smartphone },
  service:  { label: 'Service Gift',  color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/40 dark:text-violet-300 border-violet-200 dark:border-violet-800', icon: Sparkles },
};

/**
 * Total voucher duration in minutes = service + add-ons + extra time.
 * Some sources (ushweb) send `duration` instead of `duration_minutes`, and the stored
 * `total_duration` may only contain the extra minutes, so take the larger value.
 */
function getVoucherTotalDuration(v: Voucher): number {
  const num = (x: unknown) => { const n = Number(x); return Number.isFinite(n) ? n : 0; };
  const sd = (v.service_data ?? {}) as any;
  const base = num(sd.duration_minutes) || num(sd.duration);
  const addons = (v.addons ?? []).reduce((s: number, a: any) => s + (num(a.duration_minutes) || num(a.duration)), 0);
  const computed = base + addons + num(v.extra_time);
  return Math.max(computed, num(v.total_duration));
}

/**
 * Resolves the service price for a service entry on a voucher.
 * Handles both legacy single-service and multi-service entries where the price may be
 * recorded as base_price, price, effective_price, or within service_arrangement_data.
 */
function getVoucherServicePrice(sv?: VoucherServiceEntry | null): number {
  if (!sv) return 0;
  const sd: any = sv.service_data ?? {};
  const arr: any = (sv as any).service_arrangement_data ?? {};
  const val =
    sd.base_price ??
    sd.price ??
    sd.current_price ??
    sd.effective_price ??
    arr.effective_price ??
    arr.price ??
    (sv as any).base_price ??
    (sv as any).price ??
    0;
  const num = parseFloat(String(val ?? ''));
  return !isNaN(num) && num > 0 ? num : 0;
}

function getCategoryConfig(category?: string | null, voucher?: Voucher) {
  const cat = (category || '').toLowerCase();
  if (cat === 'digital' || (voucher as any)?.digital_product_data || (voucher as any)?.gift_type === 'digital' || (voucher as any)?.gift_type === 'digital_service') {
    return GIFT_CATEGORY_CONFIG.digital;
  }
  if (cat && GIFT_CATEGORY_CONFIG[cat]) {
    return GIFT_CATEGORY_CONFIG[cat];
  }
  return GIFT_CATEGORY_CONFIG.service;
}

const DELIVERY_STATUS_CONFIG: Record<
  string,
  { label: string; badgeClass: string; dotClass: string }
> = {
  ordered: {
    label: 'Ordered',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
    dotClass: 'bg-amber-500 animate-pulse',
  },
  accepted: {
    label: 'Accepted',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
    dotClass: 'bg-sky-500',
  },
  ready_to_go: {
    label: 'Ready To Go',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300',
    dotClass: 'bg-blue-500',
  },
  on_the_way: {
    label: 'On The Way',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
    dotClass: 'bg-sky-500 animate-pulse',
  },
  delivered: {
    label: 'Delivered',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  received: {
    label: 'Received',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-300',
    dotClass: 'bg-purple-500',
  },
};

const ORDER_STATUS_CONFIG: Record<
  string,
  { label: string; badgeClass: string; dotClass: string }
> = {
  active: {
    label: 'Active',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  scheduled: {
    label: 'Scheduled',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
    dotClass: 'bg-sky-500 animate-pulse',
  },
  partially_redeemed: {
    label: 'Partially Redeemed',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300',
    dotClass: 'bg-indigo-500',
  },
  redeemed: {
    label: 'Redeemed',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-300',
    dotClass: 'bg-purple-500',
  },
  expired: {
    label: 'Expired',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300',
    dotClass: 'bg-rose-500',
  },
  pending: {
    label: 'Pending',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
    dotClass: 'bg-amber-500 animate-pulse',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300',
    dotClass: 'bg-rose-500',
  },
  refunded: {
    label: 'Refunded',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300',
    dotClass: 'bg-rose-500',
  },
  fulfilled: {
    label: 'Fulfilled',
    badgeClass: 'bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300',
    dotClass: 'bg-violet-500',
  },
};

function getOrderStatusConfig(status?: string | null) {
  const s = (status || '').toLowerCase();
  if (ORDER_STATUS_CONFIG[s]) {
    return ORDER_STATUS_CONFIG[s];
  }
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' ') : '—';
  return {
    label,
    badgeClass: 'bg-muted text-muted-foreground',
    dotClass: 'bg-muted-foreground',
  };
}

const STATUS_CFG: Record<string, { label: string; pill: string; dot: string; icon: React.ElementType }> = {
  active:   { label: 'Active',    pill: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300', dot: 'bg-emerald-500',            icon: CheckCircle2 },
  scheduled:{ label: 'Scheduled', pill: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',              dot: 'bg-sky-500 animate-pulse',   icon: Calendar },
  partially_redeemed: { label: 'Partially Redeemed', pill: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300', dot: 'bg-indigo-500', icon: Star },
  redeemed: { label: 'Redeemed',  pill: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',     dot: 'bg-violet-500',             icon: Star },
  fulfilled:{ label: 'Fulfilled', pill: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',     dot: 'bg-violet-500',             icon: CheckCircle2 },
  expired:  { label: 'Expired',   pill: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',             dot: 'bg-rose-500',               icon: XCircle },
  cancelled:{ label: 'Cancelled', pill: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',             dot: 'bg-rose-500',               icon: Ban },
  refunded: { label: 'Refunded',  pill: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',             dot: 'bg-rose-500',               icon: XCircle },
  pending:  { label: 'Pending',   pill: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',         dot: 'bg-amber-500 animate-pulse', icon: Clock },
};

function statusCfg(s: string) {
  const norm = s?.toLowerCase().trim() ?? '';
  if (norm === 'payment_pending' || norm === 'created' || norm.includes('pending')) {
    return STATUS_CFG['pending'];
  }
  if (norm === 'canceled') {
    return STATUS_CFG['cancelled'];
  }
  return STATUS_CFG[norm] ?? STATUS_CFG['pending'];
}

function getVoucherPublicUrl(voucher: Voucher): string {
  const ushwebEnv = (
    process.env.NEXT_PUBLIC_USHWEB ||
    process.env.USHWEB ||
    'http://127.0.0.1:3001'
  ).trim();
  const ushwebBase = ushwebEnv.endsWith('/') ? ushwebEnv.slice(0, -1) : ushwebEnv;
  const token = voucher.public_token || (voucher as any)?.token;
  if (token) {
    return `${ushwebBase}/gift/${token}`;
  }
  if (voucher.payment_url) {
    return voucher.payment_url;
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://desk.ushspa.co';
  return `${origin}/appointments/gift-vouchers?code=${encodeURIComponent(voucher.secret_code || voucher.id)}`;
}

/**
 * Format message for SMS, WhatsApp and Copy:
 *
 * USHSPA:
 *
 * Hi {recipient_name}, you received a gift from {sender_name} !
 * Message say:
 * {gift_mesasge}
 *  🙏🏻
 *
 * View the link below to receive your gift
 *
 * {gift_voucher_url}
 */
export function buildVoucherShareMessage(voucher: Voucher): string {
  // recipient_name: comes from To
  const recipientName =
    voucher.recipient_data?.name ||
    voucher.recipient_details?.name ||
    (voucher as any).gift_to ||
    (voucher as any).recipient_name ||
    '';

  // sender_name: comes from From field of the form or choosen customer name if From field is null
  const senderName =
    (voucher as any).gift_from ||
    voucher.sender_data?.name ||
    voucher.sender_details?.name ||
    (voucher as any).sender_name ||
    'USH Spa';

  // gift_mesasge: comes from Gift Message box of the form data
  const giftMessage = (voucher.gift_message ?? (voucher as any).message ?? '').trim();

  // gift_voucher_url: is the generated url
  const giftVoucherUrl = getVoucherPublicUrl(voucher);

  const lines = [
    'USHSPA:',
    '',
    `Hi ${recipientName || 'Valued Guest'}, you received a gift from ${senderName} !`,
    'Message say:',
  ];

  if (giftMessage) {
    lines.push(giftMessage);
  }
  lines.push(' 🙏🏻');
  lines.push('');
  lines.push('View the link below to receive your gift');
  lines.push('');
  lines.push(giftVoucherUrl);

  return lines.join('\n');
}

// ── Voucher Share Dropdown ─────────────────────────────────────────────────────

interface VoucherShareDropdownProps {
  voucher: Voucher;
  label?: string;
  className?: string;
  dropUp?: boolean;
  align?: 'left' | 'right';
  iconOnly?: boolean;
  onSelectChannel: (voucher: Voucher, channel: 'sms' | 'whatsapp') => void;
  onCopyUrl?: (voucher: Voucher) => void;
}

function VoucherShareDropdown({
  voucher,
  label = 'Share',
  className,
  dropUp = false,
  align,
  iconOnly = false,
  onSelectChannel,
  onCopyUrl,
}: VoucherShareDropdownProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const effectiveAlign = align ?? (iconOnly ? 'left' : 'right');

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = buildVoucherShareMessage(voucher);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback
    }
    setCopied(true);
    onCopyUrl?.(voucher);
    setTimeout(() => {
      setCopied(false);
      setOpen(false);
    }, 1200);
  };

  const handleChannel = (channel: 'sms' | 'whatsapp') => (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    onSelectChannel(voucher, channel);
  };

  return (
    <div className="relative inline-block text-left" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          iconOnly
            ? 'grid h-6 w-6 place-items-center rounded-lg border border-border/80 bg-background/90 text-muted-foreground hover:bg-muted hover:border-primary/50 hover:text-primary transition shadow-xs cursor-pointer'
            : 'inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted hover:border-primary/40 hover:text-primary transition shadow-sm cursor-pointer',
          className
        )}
        title={iconOnly ? 'Share voucher' : label}
      >
        <Share2 className={iconOnly ? 'h-3 w-3' : 'h-3.5 w-3.5 text-muted-foreground'} />
        {!iconOnly && <span>{label}</span>}
        {!iconOnly && (
          <ChevronDown className={cn('h-3 w-3 text-muted-foreground transition-transform duration-200', open && 'rotate-180')} />
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); setOpen(false); }} />
          <div
            className={cn(
              'absolute z-50 w-52 rounded-2xl border border-border/80 bg-card p-1.5 shadow-2xl space-y-0.5 animate-in fade-in zoom-in-95 duration-150',
              effectiveAlign === 'left' ? 'left-0' : 'right-0',
              dropUp
                ? effectiveAlign === 'left' ? 'bottom-full mb-1.5 origin-bottom-left' : 'bottom-full mb-1.5 origin-bottom-right'
                : effectiveAlign === 'left' ? 'top-full mt-1.5 origin-top-left' : 'top-full mt-1.5 origin-top-right'
            )}
          >
            <div className="px-2.5 py-1 border-b border-border/40 mb-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Share Options</p>
            </div>
            <button
              type="button"
              onClick={handleChannel('sms')}
              className="flex items-center gap-2.5 w-full rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition text-left group"
            >
              <div className="grid h-7 w-7 place-items-center rounded-lg bg-blue-500/10 text-blue-500 group-hover:bg-blue-500/20 transition">
                <MessageSquare className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground leading-none">SMS</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Send reminder via SMS</p>
              </div>
            </button>
            <button
              type="button"
              onClick={handleChannel('whatsapp')}
              className="flex items-center gap-2.5 w-full rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition text-left group"
            >
              <div className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-500/10 text-emerald-500 group-hover:bg-emerald-500/20 transition">
                <MessageCircle className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground leading-none">WhatsApp</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Send reminder via WhatsApp</p>
              </div>
            </button>
            <div className="border-t border-border/40 my-1" />
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-2.5 w-full rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition text-left group"
            >
              <div className="grid h-7 w-7 place-items-center rounded-lg bg-muted text-muted-foreground group-hover:text-foreground transition">
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className={cn('font-semibold leading-none', copied ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-foreground')}>
                  {copied ? 'Copied Message!' : 'Copy Message'}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Copy formatted gift message</p>
              </div>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Edit Voucher Modal ─────────────────────────────────────────────────────────

function EditVoucherModal({
  voucher,
  isAdmin = false,
  token,
  initialMode = 'details',
  onClose,
  onSuccess,
}: {
  voucher: Voucher;
  isAdmin?: boolean;
  token?: string | null;
  initialMode?: 'details' | 'add_items';
  onClose: () => void;
  onSuccess: (updated: Voucher) => void;
}) {
  const currentUser = useAppSelector((s) => s.auth.user);
  const roleInfo = useAppSelector((s) => s.auth.roleInfo);
  const vStatus = String(voucher.status || '').toLowerCase();
  const canAddItems = Boolean(
    isAdmin && !['redeemed', 'fulfilled', 'expired', 'cancelled', 'canceled'].includes(vStatus)
  );
  const [editTab, setEditTab] = useState<'details' | 'add_items'>(
    canAddItems && initialMode === 'add_items' ? 'add_items' : 'details'
  );

  // ── Tab 1: Basic voucher details ──
  const [senderName, setSenderName] = useState(voucher.sender_data?.name || voucher.sender_details?.name || '');
  const [senderPhone, setSenderPhone] = useState(voucher.sender_data?.phone_number || voucher.sender_details?.phone_number || '');
  const [giftFrom, setGiftFrom] = useState(voucher.gift_from || voucher.sender_data?.name || '');
  const [recipientName, setRecipientName] = useState(voucher.recipient_data?.name || voucher.recipient_details?.name || '');
  const [recipientPhone, setRecipientPhone] = useState(voucher.recipient_phone || voucher.recipient_data?.phone_number || voucher.recipient_details?.phone_number || '');
  const [giftMessage, setGiftMessage] = useState(voucher.gift_message || '');
  const [updateNote, setUpdateNote] = useState('');

  // ── Tab 2: Admin Additional Services / Add-ons / Extra Time (creates a new invoice) ──
  type CatalogService = {
    id: string;
    name: string;
    base_price?: string | number;
    price?: string | number;
    duration_minutes?: number;
    currency?: string;
    extra_minutes?: number | string | null;
    price_for_extra_minutes?: number | string | null;
    is_packaged_services?: boolean;
    branches?: Array<{ id?: string; branch_id?: string; service_arrangements?: any[] }>;
  };
  type CatalogAddon = {
    id: string;
    name: string;
    description?: string | null;
    price: number;
    duration_minutes: number;
    currency?: string;
  };
  type ExtraTimeRates = {
    has: boolean;
    mins: number;
    price: number;
  };
  type ServiceDetailBundle = {
    addons: CatalogAddon[];
    rates: ExtraTimeRates;
  };

  const usedServiceIdsSet = useMemo(() => {
    const s = new Set<string>();
    (voucher.redemptions ?? []).forEach((r) => {
      (r.services ?? []).forEach((sv) => {
        if (sv.service_id) s.add(String(sv.service_id).toLowerCase());
      });
    });
    return s;
  }, [voucher.redemptions]);

  const existingVoucherServices = useMemo(() => {
    const arr = Array.isArray(voucher.services) && voucher.services.length > 0
      ? voucher.services
      : (voucher.service_id || voucher.service_data?.name)
      ? [{
          service_id: voucher.service_id || (voucher.service_data as any)?.id || '',
          service_data: voucher.service_data || { name: 'Spa Service' },
        }]
      : [];
    return arr.map((sv: any, idx: number) => {
      const sid = String(sv.service_id || sv.service_data?.id || '').trim();
      const sname = String(sv.service_data?.name || 'Spa Service');
      const isUsed = Boolean(sid && usedServiceIdsSet.has(sid.toLowerCase()));
      return { index: idx, service_id: sid, name: sname, isUsed };
    });
  }, [voucher.services, voucher.service_id, voucher.service_data, usedServiceIdsSet]);

  const unredeemedServices = useMemo(
    () => existingVoucherServices.filter((s) => !s.isUsed),
    [existingVoucherServices]
  );

  const [catalogServices, setCatalogServices] = useState<CatalogService[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [svcSearch, setSvcSearch] = useState('');

  // Cache of loaded full-detail bundles keyed by service_id
  const [detailCache, setDetailCache] = useState<Record<string, ServiceDetailBundle>>({});
  const [detailLoadingMap, setDetailLoadingMap] = useState<Record<string, boolean>>({});

  // Existing service selections keyed by service_index
  const [selectedExistingIdx, setSelectedExistingIdx] = useState<number | ''>(() =>
    unredeemedServices.length > 0 ? unredeemedServices[0].index : ''
  );
  const [existingExtraByIdx, setExistingExtraByIdx] = useState<Record<number, number>>({});
  const [existingAddonsByIdx, setExistingAddonsByIdx] = useState<Record<number, CatalogAddon[]>>({});

  // New services multi-select (exact MultiSelectDrop pattern)
  const [selectedNewServices, setSelectedNewServices] = useState<CatalogService[]>([]);
  const [newSvcExtraById, setNewSvcExtraById] = useState<Record<string, number>>({});
  const [newSvcAddonsById, setNewSvcAddonsById] = useState<Record<string, CatalogAddon[]>>({});
  const [additionNotes, setAdditionNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const vBranchId = String(voucher.branch_id || voucher.branch_data?.branch_id || '').trim().toLowerCase();
  const vArrId = String(voucher.service_arrangement_id || (voucher.service_arrangement_data as any)?.id || '').trim().toLowerCase();

  // Extract addons (from detail.addons + branch/arrangement addons) & extra-time rates matching CreateVoucherModal
  const parseServiceDetail = useCallback(
    (detail: any, fallbackSvc?: CatalogService | null): ServiceDetailBundle => {
      const addonMap = new Map<string, CatalogAddon>();
      const pushAddons = (arr: any) => {
        if (!Array.isArray(arr)) return;
        for (const a of arr) {
          if (!a || typeof a !== 'object') continue;
          const id = String(a.id ?? a.addon_id ?? '').trim();
          const price = parseFloat(String(a.price ?? a.addon_price ?? 0)) || 0;
          if (!id || price <= 0) continue;
          if (!addonMap.has(id)) {
            addonMap.set(id, {
              id,
              name: String(a.name ?? a.addon_name ?? 'Add-on'),
              description: a.description ?? a.short_description ?? null,
              price,
              duration_minutes: Number(a.duration_minutes ?? a.addon_duration ?? a.duration ?? 0) || 0,
              currency: a.currency ?? voucher.currency ?? 'KWD',
            });
          }
        }
      };

      pushAddons(detail?.addons);
      const branches = Array.isArray(detail?.branches) ? detail.branches : [];
      const matchedBranch = vBranchId
        ? branches.find((b: any) => String(b?.id ?? b?.branch_id ?? '').trim().toLowerCase() === vBranchId)
        : null;
      const arrs: any[] = [
        ...(Array.isArray(matchedBranch?.service_arrangements) ? matchedBranch.service_arrangements : []),
        ...(Array.isArray(detail?.service_arrangements) ? detail.service_arrangements : []),
      ];
      if (vArrId) {
        const matchedArr = arrs.find((a: any) => String(a?.id ?? '').trim().toLowerCase() === vArrId);
        if (matchedArr) pushAddons(matchedArr.addons);
      }
      if (addonMap.size === 0) {
        arrs.forEach((a: any) => pushAddons(a?.addons));
      }

      const mins = Number(detail?.extra_minutes ?? fallbackSvc?.extra_minutes ?? 0) || 0;
      const price = Number(detail?.price_for_extra_minutes ?? fallbackSvc?.price_for_extra_minutes ?? 0) || 0;
      const fallbackRatePerMin =
        Number(detail?.price_per_extra_minute ?? detail?.extra_time_price_per_minute ?? 0) || 0;
      const fallbackPer30 = Number(detail?.extra_time_price ?? 0) || 0;

      let rates: ExtraTimeRates;
      if (mins > 0 && price > 0) {
        rates = { has: true, mins, price };
      } else if (fallbackPer30 > 0) {
        rates = { has: true, mins: 30, price: fallbackPer30 };
      } else if (fallbackRatePerMin > 0) {
        rates = { has: true, mins: 30, price: parseFloat((fallbackRatePerMin * 30).toFixed(3)) };
      } else {
        rates = { has: false, mins: 30, price: 0 };
      }

      return { addons: Array.from(addonMap.values()), rates };
    },
    [vBranchId, vArrId, voucher.currency]
  );

  const loadServiceDetail = useCallback(
    async (serviceId: string, fallbackSvc?: CatalogService | null) => {
      if (!serviceId) return;
      setDetailLoadingMap((m) => ({ ...m, [serviceId]: true }));
      try {
        const r = await authedFetch(`/api/v1/services/${serviceId}/full-detail/`, {
          headers: token ? { Authorization: `Bearer ${token}`, Accept: 'application/json' } : { Accept: 'application/json' },
        });
        if (!r.ok) return;
        const d = await r.json().catch(() => null);
        if (!d) return;
        const bundle = parseServiceDetail(d?.data ?? d, fallbackSvc);
        setDetailCache((prev) => ({ ...prev, [serviceId]: bundle }));
      } catch {
        // ignore
      } finally {
        setDetailLoadingMap((m) => ({ ...m, [serviceId]: false }));
      }
    },
    [token, parseServiceDetail]
  );

  // Fetch service catalog when admin opens the Add Items tab
  useEffect(() => {
    if (!canAddItems || editTab !== 'add_items' || catalogServices.length > 0) return;
    let cancelled = false;
    setLoadingCatalog(true);
    authedFetch('/api/v1/services/?all=true', {
      headers: token ? { Authorization: `Bearer ${token}`, Accept: 'application/json' } : { Accept: 'application/json' },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : data?.results ?? data?.data ?? [];
        const filtered = list.filter((s: any) => {
          if (s?.is_active === false) return false;
          if (!vBranchId || !Array.isArray(s?.branches) || s.branches.length === 0) return true;
          return s.branches.some((b: any) => String(b?.id ?? b?.branch_id ?? '').trim().toLowerCase() === vBranchId);
        });
        setCatalogServices(filtered);
      })
      .catch(() => {
        if (!cancelled) setCatalogServices([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canAddItems, editTab, catalogServices.length, token, vBranchId]);

  // Load full detail for currently selected existing service
  useEffect(() => {
    if (!canAddItems || editTab !== 'add_items' || selectedExistingIdx === '') return;
    const target = existingVoucherServices.find((s) => s.index === selectedExistingIdx);
    if (!target?.service_id || detailCache[target.service_id] || detailLoadingMap[target.service_id]) return;
    void loadServiceDetail(target.service_id);
  }, [canAddItems, editTab, selectedExistingIdx, existingVoucherServices, detailCache, detailLoadingMap, loadServiceDetail]);

  const handleToggleNewService = (svc: CatalogService) => {
    const id = String(svc.id);
    const exists = selectedNewServices.some((x) => String(x.id) === id);
    if (exists) {
      setSelectedNewServices((prev) => prev.filter((x) => String(x.id) !== id));
      setNewSvcExtraById((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setNewSvcAddonsById((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } else {
      setSelectedNewServices((prev) => [...prev, svc]);
      if (!detailCache[id] && !detailLoadingMap[id]) {
        void loadServiceDetail(id, svc);
      }
    }
  };

  const calcExtraPrice = (mins: number, rates?: ExtraTimeRates | null): number => {
    if (!mins || !rates?.has || !rates.mins || !rates.price) return 0;
    return parseFloat(((mins / rates.mins) * rates.price).toFixed(3));
  };

  // Build normalized payloads for existing service additions & new services
  const existingServiceAdditionsPayload = useMemo(() => {
    const out: Array<{
      service_index: number;
      service_id: string | null;
      service_name: string;
      addons: CatalogAddon[];
      extra_time: number;
      price_for_extra_time: number;
    }> = [];
    for (const sv of unredeemedServices) {
      const addons = existingAddonsByIdx[sv.index] || [];
      const extraMins = existingExtraByIdx[sv.index] || 0;
      const bundle = sv.service_id ? detailCache[sv.service_id] : null;
      const extraPrice = calcExtraPrice(extraMins, bundle?.rates);
      if (addons.length > 0 || (extraMins > 0 && extraPrice > 0)) {
        out.push({
          service_index: sv.index,
          service_id: sv.service_id || null,
          service_name: sv.name,
          addons,
          extra_time: extraMins,
          price_for_extra_time: extraPrice,
        });
      }
    }
    return out;
  }, [unredeemedServices, existingAddonsByIdx, existingExtraByIdx, detailCache]);

  const newServicesPayload = useMemo(() => {
    return selectedNewServices.map((svc) => {
      const id = String(svc.id);
      const basePrice = parseFloat(String(svc.base_price ?? svc.price ?? 0)) || 0;
      const addons = newSvcAddonsById[id] || [];
      const extraMins = newSvcExtraById[id] || 0;
      const bundle = detailCache[id];
      const extraPrice = calcExtraPrice(extraMins, bundle?.rates);
      return {
        service_id: id,
        service_name: svc.name,
        price: basePrice,
        duration_minutes: Number(svc.duration_minutes ?? 60) || 60,
        addons,
        extra_time: extraMins,
        price_for_extra_time: extraPrice,
        service_data: svc as Record<string, any>,
      };
    });
  }, [selectedNewServices, newSvcAddonsById, newSvcExtraById, detailCache]);

  const additionalInvoiceTotal = useMemo(() => {
    let sum = 0;
    existingServiceAdditionsPayload.forEach((item) => {
      item.addons.forEach((a) => { sum += a.price; });
      sum += item.price_for_extra_time;
    });
    newServicesPayload.forEach((s) => {
      sum += s.price;
      s.addons.forEach((a) => { sum += a.price; });
      sum += s.price_for_extra_time;
    });
    return sum;
  }, [existingServiceAdditionsPayload, newServicesPayload]);

  const hasQueuedAdditions = existingServiceAdditionsPayload.length > 0 || newServicesPayload.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const actorRole = roleInfo?.role_name || currentUser?.role_name || currentUser?.role || currentUser?.user_type || 'Staff';
    const actorName = currentUser?.name || 'Staff';
    const commonHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-User-Id': currentUser?.id ? String(currentUser.id) : '',
      'X-User-Name': encodeURIComponent(actorName),
      'X-User-Role': encodeURIComponent(actorRole),
    };

    try {
      let latestVoucher: Voucher = voucher;

      // 1. If on Details tab (or if details changed), PATCH voucher details
      const detailsChanged =
        senderName.trim() !== (voucher.sender_data?.name || voucher.sender_details?.name || '').trim() ||
        senderPhone.trim() !== (voucher.sender_data?.phone_number || voucher.sender_details?.phone_number || '').trim() ||
        giftFrom.trim() !== (voucher.gift_from || voucher.sender_data?.name || '').trim() ||
        recipientName.trim() !== (voucher.recipient_data?.name || voucher.recipient_details?.name || '').trim() ||
        recipientPhone.trim() !== (voucher.recipient_phone || voucher.recipient_data?.phone_number || voucher.recipient_details?.phone_number || '').trim() ||
        giftMessage.trim() !== (voucher.gift_message || '').trim() ||
        Boolean(updateNote.trim());

      if (editTab === 'details' || detailsChanged) {
        const payload: Record<string, any> = {
          sender_data: {
            ...(voucher.sender_data || {}),
            name: senderName.trim(),
            phone_number: senderPhone.trim(),
          },
          recipient_phone: recipientPhone.trim(),
          gift_to: recipientName.trim() || undefined,
          recipient_data: {
            ...(voucher.recipient_data || {}),
            name: recipientName.trim(),
            phone_number: recipientPhone.trim(),
          },
          gift_message: giftMessage.trim(),
          gift_from: giftFrom.trim() || senderName.trim(),
          update_note: updateNote.trim() || undefined,
          changed_by: currentUser?.id ? String(currentUser.id) : undefined,
          changed_by_name: actorName,
          changed_by_role: actorRole,
          change_by_user_data: currentUser ? {
            id: String(currentUser.id),
            name: currentUser.name,
            role: actorRole,
            email: currentUser.email || '',
          } : undefined,
        };

        const res = await authedFetch(`/booknpay/api/v1/vouchers/${voucher.id}/`, {
          method: 'PATCH',
          headers: commonHeaders,
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.detail || body.message || `Failed to update voucher (Error ${res.status})`);
        }

        const resJson = await res.json();
        latestVoucher = (resJson?.data && typeof resJson.data === 'object') ? resJson.data : resJson;
      }

      // 2. If admin selected new services, add-ons, or extra minutes, create a separate invoice
      if (canAddItems && hasQueuedAdditions) {
        const addPayload = {
          new_services: newServicesPayload,
          existing_service_additions: existingServiceAdditionsPayload.map((a) => ({
            service_index: a.service_index,
            service_id: a.service_id,
            addons: a.addons,
            extra_time: a.extra_time,
            price_for_extra_time: a.price_for_extra_time,
          })),
          notes: additionNotes.trim() || updateNote.trim() || undefined,
          changed_by: currentUser?.id ? String(currentUser.id) : undefined,
          changed_by_name: actorName,
          changed_by_role: actorRole,
        };

        const addRes = await authedFetch(`/booknpay/api/v1/vouchers/${voucher.id}/additional-charges/`, {
          method: 'POST',
          headers: commonHeaders,
          body: JSON.stringify(addPayload),
        });

        if (!addRes.ok) {
          const errBody = await addRes.json().catch(() => ({}));
          throw new Error(errBody.detail || errBody.message || `Failed to add items & create invoice (Error ${addRes.status})`);
        }

        const addJson = await addRes.json();
        if (addJson?.voucher && typeof addJson.voucher === 'object') {
          latestVoucher = addJson.voucher;
        }
      } else if (editTab === 'add_items' && !hasQueuedAdditions) {
        throw new Error('Please select at least one new service, add-on, or extra time before creating the invoice.');
      }

      invalidateVoucherCaches();
      onSuccess(latestVoucher);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update voucher');
    } finally {
      setSubmitting(false);
    }
  };

  // Reusable Extra Time selector matching CreateVoucherModal screenshot 1
  const renderExtraTimeSelector = (
    rates: ExtraTimeRates | undefined,
    selectedMins: number,
    onSelect: (mins: number) => void
  ) => {
    if (!rates?.has) return null;
    const curr = voucher.currency || 'KWD';
    return (
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Timer className="h-4 w-4 text-muted-foreground/80 shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            EXTRA TIME
          </span>
          <span className="text-[11px] text-muted-foreground/75">
            ({rates.price.toFixed(3)} {curr} / {rates.mins} min)
          </span>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[0, 30, 60].map((mins) => {
            const active = selectedMins === mins;
            const p = mins > 0 ? calcExtraPrice(mins, rates) : 0;
            return (
              <button
                key={mins}
                type="button"
                onClick={() => onSelect(mins)}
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
                    +{p.toFixed(3)} {curr}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  // Reusable Add-ons (Optional) 2-column card grid matching CreateVoucherModal screenshot 3
  const renderAddonsGrid = (
    addonsList: CatalogAddon[],
    selectedAddons: CatalogAddon[],
    onToggle: (addon: CatalogAddon) => void
  ) => {
    if (!addonsList.length) return null;
    const curr = voucher.currency || 'KWD';
    const selTotal = selectedAddons.reduce((s, a) => s + a.price, 0);
    return (
      <div className="rounded-2xl border border-[#dbcdc2] dark:border-border/70 bg-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Package className="h-3.5 w-3.5 text-[#543c30] dark:text-primary shrink-0" />
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#543c30] dark:text-foreground">
              ADD-ONS (OPTIONAL)
            </span>
          </div>
          {selectedAddons.length > 0 && (
            <span className="text-xs font-extrabold text-[#543c30] dark:text-primary">
              {selectedAddons.length} selected • +{selTotal.toFixed(3)} {curr}
            </span>
          )}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {addonsList.map((addon) => {
            const checked = selectedAddons.some((a) => a.id === addon.id);
            return (
              <button
                key={addon.id}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => onToggle(addon)}
                className={cn(
                  'flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition-all text-left w-full select-none',
                  checked
                    ? 'border-[#543c30] bg-[#f5efe9] dark:border-primary dark:bg-primary/10'
                    : 'border-[#e8ddd7] bg-card hover:border-[#dbcdc2] dark:border-border/60 dark:hover:bg-muted/30'
                )}
              >
                <div
                  className={cn(
                    'mt-0.5 h-4 w-4 shrink-0 rounded border-2 grid place-items-center transition',
                    checked
                      ? 'bg-[#543c30] border-[#543c30] dark:bg-primary dark:border-primary'
                      : 'bg-card border-[#dbcdc2] dark:border-border'
                  )}
                >
                  {checked && <Check className="h-2.5 w-2.5 text-white" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-tight leading-tight text-[#2c1a12] dark:text-foreground">
                    {addon.name}
                  </p>
                  {addon.description && (
                    <p className="text-[11px] mt-1 leading-snug line-clamp-3 text-[#8a6f63] dark:text-muted-foreground">
                      {addon.description}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2.5">
                    {addon.duration_minutes > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#8a6f63] dark:text-muted-foreground">
                        <Timer className="h-3 w-3" />
                        {addon.duration_minutes} min
                      </span>
                    )}
                    <span className="text-[11px] font-extrabold text-[#543c30] dark:text-primary">
                      +{addon.price.toFixed(3)} {addon.currency || curr}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-border bg-card shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-border/50 bg-muted/30 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
              <Edit3 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-foreground">Edit Gift Voucher</h3>
              <p className="text-[11px] text-muted-foreground">
                {canAddItems
                  ? 'Update details or add services, add-ons & extra minutes (creates new invoice)'
                  : 'Update sender, recipient, and message'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted transition cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        {canAddItems && (
          <div className="flex items-center gap-1 border-b border-border/40 bg-muted/15 px-6 pt-2">
            <button
              type="button"
              onClick={() => setEditTab('details')}
              className={cn(
                'px-3.5 py-2 text-xs font-bold border-b-2 transition -mb-px cursor-pointer',
                editTab === 'details'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              Voucher Details
            </button>
            <button
              type="button"
              onClick={() => setEditTab('add_items')}
              className={cn(
                'px-3.5 py-2 text-xs font-bold border-b-2 transition -mb-px cursor-pointer flex items-center gap-1.5',
                editTab === 'add_items'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Add Services / Add-ons / Extra Time
              {hasQueuedAdditions && (
                <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] text-white font-bold">
                  {existingServiceAdditionsPayload.length + newServicesPayload.length}
                </span>
              )}
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-6 space-y-4 text-xs">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {editTab === 'details' ? (
            <>
              {/* From / Sender */}
              <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 space-y-3">
                <p className="font-bold uppercase tracking-wider text-[10px] text-primary flex items-center gap-1.5">
                  <User className="h-3 w-3" /> From (Sender Details)
                </p>
                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Sender Name</label>
                    <input
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="e.g. Sarah Smith"
                      required
                      className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Sender Phone</label>
                      <input
                        type="text"
                        value={senderPhone}
                        onChange={(e) => setSenderPhone(e.target.value)}
                        placeholder="e.g. +965 99123456"
                        className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Gift From (Signature)</label>
                      <input
                        type="text"
                        value={giftFrom}
                        onChange={(e) => setGiftFrom(e.target.value)}
                        placeholder="e.g. With love, Sarah"
                        className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* To / Recipient */}
              <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 space-y-3">
                <p className="font-bold uppercase tracking-wider text-[10px] text-primary flex items-center gap-1.5">
                  <UserCheck className="h-3 w-3" /> To (Recipient Details)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Recipient Name</label>
                    <input
                      type="text"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="e.g. Fatima Al-Ali"
                      className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Recipient Phone</label>
                    <input
                      type="text"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      placeholder="e.g. +965 98765432"
                      className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>
              </div>

              {/* Gift Message */}
              <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 space-y-2">
                <p className="font-bold uppercase tracking-wider text-[10px] text-primary flex items-center gap-1.5">
                  <MessageSquare className="h-3 w-3" /> Gift Message
                </p>
                <textarea
                  rows={3}
                  value={giftMessage}
                  onChange={(e) => setGiftMessage(e.target.value)}
                  placeholder="Personal message for the recipient..."
                  className="w-full rounded-xl border border-border bg-card p-3 text-xs font-medium outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none"
                />
              </div>

              {/* Note */}
              <div>
                <label className="block text-[11px] font-semibold text-muted-foreground mb-1">Update Reason / Note (Optional)</label>
                <input
                  type="text"
                  value={updateNote}
                  onChange={(e) => setUpdateNote(e.target.value)}
                  placeholder="e.g. Customer requested phone number correction"
                  className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </>
          ) : (
            /* ── TAB 2: ADD SERVICES / ADD-ONS / EXTRA MINUTES (NEW INVOICE) ── */
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-300/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Adding services, add-ons, or extra minutes creates a <strong>new separate invoice</strong> and sets this voucher to <strong>Payment Pending</strong>. Once all invoices are paid, the voucher will automatically activate and send SMS/WhatsApp to the recipient.
                </span>
              </div>

              {/* A. Add Extra Time / Add-ons to Existing Unredeemed Service */}
              {unredeemedServices.length > 0 && (() => {
                const activeTarget = existingVoucherServices.find((s) => s.index === selectedExistingIdx) || unredeemedServices[0];
                const bundle = activeTarget?.service_id ? detailCache[activeTarget.service_id] : undefined;
                const isDetailBusy = Boolean(activeTarget?.service_id && detailLoadingMap[activeTarget.service_id]);
                const curExtraMins = existingExtraByIdx[activeTarget.index] || 0;
                const curAddons = existingAddonsByIdx[activeTarget.index] || [];
                return (
                  <div className="rounded-2xl border border-[#dbcdc2] dark:border-border/60 bg-card p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#e8ddd7] dark:border-border/40">
                      <p className="font-extrabold uppercase tracking-wider text-[11px] text-[#543c30] dark:text-primary flex items-center gap-1.5">
                        <Timer className="h-3.5 w-3.5" /> Existing Service Additions
                      </p>
                      {unredeemedServices.length > 1 ? (
                        <select
                          value={activeTarget.index}
                          onChange={(e) => setSelectedExistingIdx(Number(e.target.value))}
                          className="h-8 rounded-xl border border-border bg-muted/20 px-2.5 text-xs font-semibold outline-none focus:border-primary"
                        >
                          {unredeemedServices.map((sv) => (
                            <option key={sv.index} value={sv.index}>
                              #{sv.index + 1} {sv.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs font-bold text-foreground">{activeTarget.name}</span>
                      )}
                    </div>

                    {isDetailBusy ? (
                      <div className="flex items-center gap-2 text-muted-foreground py-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading service add-ons &amp; extra time options…
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* 1. Extra Time (exact Screenshot 1 UI) */}
                        {renderExtraTimeSelector(bundle?.rates, curExtraMins, (mins) =>
                          setExistingExtraByIdx((prev) => ({ ...prev, [activeTarget.index]: mins }))
                        )}

                        {/* 2. Add-ons (Optional) (exact Screenshot 3 UI) */}
                        {renderAddonsGrid(bundle?.addons || [], curAddons, (addon) => {
                          setExistingAddonsByIdx((prev) => {
                            const list = prev[activeTarget.index] || [];
                            const exists = list.some((a) => a.id === addon.id);
                            return {
                              ...prev,
                              [activeTarget.index]: exists
                                ? list.filter((a) => a.id !== addon.id)
                                : [...list, addon],
                            };
                          });
                        })}

                        {!bundle?.rates?.has && !(bundle?.addons?.length) && (
                          <p className="text-xs text-muted-foreground italic">
                            No extra time or add-on options configured for this service.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* B. Add New Services (exact Screenshot 2 MultiSelectDrop UI) */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5">
                  <Scissors className="h-3.5 w-3.5 text-[#543c30] dark:text-primary" />
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#543c30] dark:text-foreground">
                    SERVICES
                  </span>
                </div>

                <MultiSelectDrop<CatalogService>
                  items={catalogServices}
                  selectedIds={selectedNewServices.map((s) => String(s.id))}
                  getId={(x) => String(x.id)}
                  search={svcSearch}
                  onSearch={setSvcSearch}
                  onToggle={handleToggleNewService}
                  placeholder="Search and select one or more spa services..."
                  loading={loadingCatalog}
                  icon={Scissors}
                  renderItem={(x, checked) => {
                    const svcPrice = parseFloat(String(x.base_price ?? x.price ?? 0)) || 0;
                    const curr = x.currency || voucher.currency || 'KWD';
                    return (
                      <div className="flex items-center gap-3 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold uppercase tracking-tight truncate text-[#2c1a12] dark:text-foreground">
                            {x.name}
                          </p>
                          <p className="text-[11px] text-[#8a6f63] dark:text-muted-foreground">
                            {[
                              x.duration_minutes ? `${x.duration_minutes} min` : '',
                              svcPrice > 0 ? `${svcPrice.toFixed(3)} ${curr}` : '',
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

                {selectedNewServices.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedNewServices.map((x, i) => (
                      <span
                        key={x.id}
                        className="inline-flex items-center gap-1 rounded-full bg-[#f2ede9] text-[#543c30] dark:bg-primary/15 dark:text-primary px-2.5 py-1 text-[11px] font-bold"
                      >
                        {i + 1}. {x.name}
                        <button
                          type="button"
                          onClick={() => handleToggleNewService(x)}
                          aria-label={`Remove ${x.name}`}
                          className="hover:opacity-75 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Per-new-service Extra Time & Add-ons cards */}
                {selectedNewServices.map((svc) => {
                  const id = String(svc.id);
                  const bundle = detailCache[id];
                  const isBusy = Boolean(detailLoadingMap[id]);
                  const extraMins = newSvcExtraById[id] || 0;
                  const chosenAddons = newSvcAddonsById[id] || [];
                  const basePrice = parseFloat(String(svc.base_price ?? svc.price ?? 0)) || 0;
                  const extraPrice = calcExtraPrice(extraMins, bundle?.rates);
                  const addonsSum = chosenAddons.reduce((s, a) => s + a.price, 0);
                  const totalDur = (Number(svc.duration_minutes ?? 60) || 60) + extraMins + chosenAddons.reduce((s, a) => s + a.duration_minutes, 0);
                  return (
                    <div
                      key={id}
                      className="rounded-2xl border border-[#dbcdc2] dark:border-border/60 bg-card p-4 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e8ddd7] dark:border-border/40">
                        <p className="text-xs font-extrabold uppercase text-[#2c1a12] dark:text-foreground truncate">
                          {svc.name}
                        </p>
                        <span className="text-xs font-extrabold text-[#543c30] dark:text-primary shrink-0">
                          {formatAmount(basePrice + extraPrice + addonsSum, voucher.currency)} • {totalDur} min
                        </span>
                      </div>

                      {isBusy ? (
                        <div className="flex items-center gap-2 text-muted-foreground py-1">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading extra time &amp; add-ons…
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {renderExtraTimeSelector(bundle?.rates, extraMins, (mins) =>
                            setNewSvcExtraById((prev) => ({ ...prev, [id]: mins }))
                          )}
                          {renderAddonsGrid(bundle?.addons || [], chosenAddons, (addon) => {
                            setNewSvcAddonsById((prev) => {
                              const list = prev[id] || [];
                              const exists = list.some((a) => a.id === addon.id);
                              return {
                                ...prev,
                                [id]: exists ? list.filter((a) => a.id !== addon.id) : [...list, addon],
                              };
                            });
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* C. New Supplementary Invoice Preview */}
              {hasQueuedAdditions && (
                <div className="rounded-2xl border border-violet-300/60 bg-violet-50/50 dark:bg-violet-950/20 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="font-bold uppercase tracking-wider text-[10px] text-violet-700 dark:text-violet-300">
                      New Supplementary Invoice Preview
                    </p>
                    <span className="font-mono text-sm font-extrabold text-violet-700 dark:text-violet-300">
                      +{formatAmount(additionalInvoiceTotal, voucher.currency)}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {existingServiceAdditionsPayload.map((item) => (
                      <div key={`ex-${item.service_index}`} className="rounded-xl bg-card border border-border/40 px-3 py-2 space-y-0.5">
                        <p className="font-bold text-foreground">On: {item.service_name}</p>
                        {item.extra_time > 0 && (
                          <p className="text-[11px] text-muted-foreground">
                            + Extra Time: {item.extra_time} min ({formatAmount(item.price_for_extra_time, voucher.currency)})
                          </p>
                        )}
                        {item.addons.map((a) => (
                          <p key={a.id} className="text-[11px] text-muted-foreground">
                            + Add-on: {a.name} ({formatAmount(a.price, voucher.currency)})
                          </p>
                        ))}
                      </div>
                    ))}
                    {newServicesPayload.map((s) => (
                      <div key={`new-${s.service_id}`} className="rounded-xl bg-card border border-border/40 px-3 py-2 space-y-0.5">
                        <p className="font-bold text-foreground">
                          New Service: {s.service_name} ({formatAmount(s.price, voucher.currency)})
                        </p>
                        {s.extra_time > 0 && (
                          <p className="text-[11px] text-muted-foreground">
                            + Extra Time: {s.extra_time} min ({formatAmount(s.price_for_extra_time, voucher.currency)})
                          </p>
                        )}
                        {s.addons.map((a) => (
                          <p key={a.id} className="text-[11px] text-muted-foreground">
                            + Add-on: {a.name} ({formatAmount(a.price, voucher.currency)})
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={additionNotes}
                    onChange={(e) => setAdditionNotes(e.target.value)}
                    placeholder="Notes for this new invoice (optional)"
                    className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs outline-none focus:border-primary"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2 pt-2 border-t border-border/40">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 h-10 rounded-xl border border-border bg-muted/40 text-xs font-semibold hover:bg-muted transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (editTab === 'add_items' && !hasQueuedAdditions)}
              className="flex-1 h-10 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              <span>
                {hasQueuedAdditions
                  ? `Create Invoice (+${formatAmount(additionalInvoiceTotal, voucher.currency)})`
                  : 'Save Changes'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Reschedule Gift Delivery Modal ─────────────────────────────────────────────

interface RescheduleDeliveryModalProps {
  voucher: Voucher;
  token?: string | null;
  onClose: () => void;
  onSuccess: (updated: Partial<Voucher>) => void;
}

function RescheduleDeliveryModal({
  voucher,
  token,
  onClose,
  onSuccess,
}: RescheduleDeliveryModalProps) {
  const currentUser = useAppSelector((s) => s.auth.user);
  const roleInfo = useAppSelector((s) => s.auth.roleInfo);
  const existingDt = voucher.scheduled_delivery_at ? new Date(voucher.scheduled_delivery_at) : null;
  const initialDate = existingDt ? existingDt.toISOString().split('T')[0] : '';
  const initialTime = existingDt
    ? `${String(existingDt.getHours()).padStart(2, '0')}:${String(existingDt.getMinutes()).padStart(2, '0')}`
    : '12:00';

  const [deliveryDate, setDeliveryDate] = useState(initialDate);
  const [deliveryTime, setDeliveryTime] = useState(initialTime);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!deliveryDate || !deliveryTime) {
      setError('Please choose both a delivery date and time.');
      return;
    }

    const targetDt = new Date(`${deliveryDate}T${deliveryTime}:00`);
    const now = new Date();
    if (isNaN(targetDt.getTime())) {
      setError('Invalid date or time selected.');
      return;
    }
    if (targetDt.getTime() < now.getTime() + 4 * 60 * 1000) {
      setError('Scheduled delivery time must be in the future (at least 5 minutes from now).');
      return;
    }
    const maxDt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    if (targetDt.getTime() > maxDt.getTime()) {
      setError('Delivery cannot be scheduled more than 2 months (60 days) in advance.');
      return;
    }

    setIsSubmitting(true);
    const newScheduledAt = `${deliveryDate}T${deliveryTime}:00`;
    const actorRole = roleInfo?.role_name || currentUser?.role_name || currentUser?.role || currentUser?.user_type || 'Staff';
    const actorName = currentUser?.name || 'Staff';

    try {
      const res = await authedFetch(`/booknpay/api/v1/vouchers/${voucher.id}/schedule/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'X-User-Id': currentUser?.id ? String(currentUser.id) : '',
          'X-User-Name': encodeURIComponent(actorName),
          'X-User-Role': encodeURIComponent(actorRole),
        },
        body: JSON.stringify({
          scheduled_delivery_at: newScheduledAt,
          changed_by: currentUser?.id ? String(currentUser.id) : undefined,
          changed_by_name: actorName,
          changed_by_role: actorRole,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.detail || data?.message || `Failed to reschedule (HTTP ${res.status})`);
      }

      onSuccess({
        scheduled_delivery_at: newScheduledAt,
        reschedule_count: (voucher.reschedule_count || 0) + 1,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reschedule delivery');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="relative w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-foreground">Reschedule Gift Delivery</h3>
              <p className="text-xs text-muted-foreground">Code: {voucher.secret_code || voucher.id}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-muted text-muted-foreground transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                New Delivery Date:
              </label>
              <input
                type="date"
                min={new Date().toISOString().split('T')[0]}
                max={new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs outline-none focus:border-primary"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                New Delivery Time (Kuwait Time - Asia/Kuwait):
              </label>
              <input
                type="time"
                value={deliveryTime}
                onChange={(e) => setDeliveryTime(e.target.value)}
                className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs outline-none focus:border-primary"
                required
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-muted/40 border border-border/40 text-[11px] text-muted-foreground leading-relaxed space-y-1">
            <p className="font-bold text-foreground">Important Policy:</p>
            <p>• Delivery can be rescheduled up to 2 months from today.</p>
            <p>• The EventBridge schedule will be updated immediately.</p>
            <p>• The 60-day voucher validity starts upon actual delivery.</p>
            {Boolean(voucher.reschedule_count) && (
              <p className="text-amber-700 dark:text-amber-400 font-semibold">
                Previously rescheduled: {voucher.reschedule_count} time(s).
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl text-xs font-semibold hover:bg-muted text-muted-foreground transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 shadow-sm transition flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                'Confirm Reschedule'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Voucher Detail Modal ───────────────────────────────────────────────────────

function VoucherDetailModal({
  voucher: initialVoucher,
  token,
  employeeMap,
  onClose,
  onShare,
  onCopyUrl,
  onReschedule,
  onRedeem,
  onRefresh,
}: {
  voucher: Voucher;
  token?: string | null;
  employeeMap?: Record<string, string>;
  onClose: () => void;
  onShare?: (voucher: Voucher, channel: 'sms' | 'whatsapp') => void;
  onCopyUrl?: (voucher: Voucher) => void;
  onReschedule?: (voucher: Voucher, bookingId?: string, bookingData?: any) => void;
  onRedeem?: (voucher: Voucher, initialAvailabilitiesPromise?: Promise<any>) => void;
  onRefresh?: () => void;
}) {
  const [voucher, setVoucher] = useState<Voucher>(initialVoucher);
  useEffect(() => {
    setVoucher(initialVoucher);
  }, [initialVoucher]);

  const { canEditGiftVoucher, isAdmin } = usePermissions();
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);

  const normVoucherStatus = String(voucher.status || '').toLowerCase().trim();
  const canAdminCancelVoucher =
    isAdmin &&
    !['fulfilled', 'redeemed', 'cancelled', 'expired'].includes(normVoucherStatus);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const [activeTab, setActiveTab] = useState<'details' | 'payments' | 'history'>('details');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [copiedPaymentUrl, setCopiedPaymentUrl] = useState(false);

  // Payment links, payments & invoice state
  const [paymentLinks, setPaymentLinks] = useState<PaymentLink[]>([]);
  const [voucherPayments, setVoucherPayments] = useState<Record<string, any>[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [syncingLink, setSyncingLink] = useState(false);
  const [renewingLink, setRenewingLink] = useState(false);
  const [renewError, setRenewError] = useState<string | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [selectedInvoicePopup, setSelectedInvoicePopup] = useState<{
    invoiceNumber: string;
    paymentNumber: string | null;
    amount: number;
    currency: string;
    status: string;
    paymentMethod: string | null;
    paymentProvider: string | null;
    transactionId: string | null;
    traceId: string | null;
    paidAt: string | null;
  } | null>(null);
  const [showMakePaymentModal, setShowMakePaymentModal] = useState(false);
  const [selectedPaymentTarget, setSelectedPaymentTarget] = useState<{
    amount: number;
    invoiceId?: string | null;
    invoiceNumber?: string | null;
    supplementaryPaymentId?: string | null;
    allowSplit?: boolean;
  } | null>(null);
  const [editModalInitialMode, setEditModalInitialMode] = useState<'details' | 'add_items'>('details');
  const [showRescheduleDeliveryModal, setShowRescheduleDeliveryModal] = useState(false);
  const [invoiceRecord, setInvoiceRecord] = useState<Record<string, any> | null>(null);

  const catCfg = getCategoryConfig(voucher.gift_category, voucher);
  const CatIcon = catCfg.icon;
  const isPhysical = (voucher.gift_category || '').toLowerCase() === 'physical';
  const isDigital = (voucher.gift_category || '').toLowerCase() === 'digital' || Boolean(voucher.digital_product_data);
  const delCfg = DELIVERY_STATUS_CONFIG[voucher.delivery_status || 'ordered'] ?? DELIVERY_STATUS_CONFIG.ordered;
  const ordStatusCfg = getOrderStatusConfig(voucher.status);

  const isExpired = voucher.expire_date && new Date(voucher.expire_date) < new Date();
  const isPartiallyRedeemed = voucher.status?.toLowerCase() === 'partially_redeemed';
  const canRedeem = !isExpired && (voucher.status?.toLowerCase() === 'active' || isPartiallyRedeemed);
  const isRedeemed = !isPartiallyRedeemed && (voucher.status?.toLowerCase() === 'redeemed' || !!voucher.redeemed_at);
  const isDeliveryScheduled = voucher.status?.toLowerCase() === 'scheduled';
  const bookingId =
    voucher.redeemed_booking_id ||
    voucher.booking_id ||
    voucher.booking_data?.id ||
    (voucher.booking_data as any)?.booking_id ||
    (voucher as any)?.redeemed_booking?.id ||
    (voucher as any)?.booking?.id ||
    null;

  const [fetchedBooking, setFetchedBooking] = useState<BookingData | null>(null);
  const [loadingBooking, setLoadingBooking] = useState(false);
  const [resolvedPrimaryTherapist, setResolvedPrimaryTherapist] = useState<Record<string, any> | null>(null);
  const [resolvedSecondaryTherapist, setResolvedSecondaryTherapist] = useState<Record<string, any> | null>(null);

  const [fetchedPackageDetail, setFetchedPackageDetail] = useState<{
    id: string;
    name: string;
    base_price?: string | number;
    duration_minutes?: number;
    included_services: Array<{ id: string; name: string; duration_minutes: number }>;
    included_addons?: Array<{ id: string; name: string; duration_minutes: number; price?: string | number }>;
  } | null>(null);

  const primaryVoucherServiceId = String(
    voucher.service_id ||
    voucher.services?.[0]?.service_id ||
    (voucher.service_data as any)?.id ||
    (voucher.services?.[0]?.service_data as any)?.id ||
    ''
  ).trim();

  useEffect(() => {
    setFetchedPackageDetail(null);
    if (!primaryVoucherServiceId) return;
    let cancelled = false;
    authedFetch(`/api/v1/services/${primaryVoucherServiceId}/`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        const svc = (d?.data ?? d) as Record<string, any>;
        const inc = Array.isArray(svc?.included_services) ? svc.included_services : [];
        const incAddons = Array.isArray(svc?.included_addons)
          ? svc.included_addons
          : Array.isArray(svc?.package_addons)
          ? svc.package_addons
          : [];
        const isPkg = Boolean(
          svc?.is_packaged_services === true ||
          String(svc?.is_packaged_services).toLowerCase() === 'true' ||
          svc?.is_packaged === true ||
          String(svc?.is_packaged).toLowerCase() === 'true' ||
          inc.length > 0 ||
          incAddons.length > 0
        );
        if (!isPkg) return;
        setFetchedPackageDetail({
          id: String(svc.id ?? primaryVoucherServiceId),
          name: String(svc.name ?? voucher.service_data?.name ?? 'Package'),
          base_price: svc.base_price ?? voucher.service_data?.base_price,
          duration_minutes: Number(svc.duration_minutes ?? voucher.service_data?.duration_minutes ?? 0),
          included_services: inc.map((c: any) => ({
            id: String(c.id ?? c.service_id ?? ''),
            name: String(c.name ?? c.service_name ?? 'Service'),
            duration_minutes: Number(c.duration_minutes ?? c.duration ?? 0) || 0,
          })),
          included_addons: incAddons.map((a: any) => ({
            id: String(a.id ?? a.addon_id ?? ''),
            name: String(a.name ?? a.addon_name ?? 'Add-on'),
            duration_minutes: Number(a.duration_minutes ?? a.addon_duration ?? a.duration ?? 0) || 0,
            price: a.price ?? a.addon_price ?? 0,
          })),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [primaryVoucherServiceId, voucher.id, voucher.service_data?.name, voucher.service_data?.base_price, token]);

  const physicalItems: OrderedItem[] = useMemo(() => {
    const rawOrdered = voucher.ordered_items as unknown;
    const fromOrdered: OrderedItem[] = Array.isArray(rawOrdered)
      ? rawOrdered.filter((x): x is OrderedItem => Boolean(x && typeof x === 'object'))
      : rawOrdered && typeof rawOrdered === 'object' && Array.isArray((rawOrdered as any).items)
      ? (rawOrdered as any).items.filter((x: unknown): x is OrderedItem => Boolean(x && typeof x === 'object'))
      : rawOrdered && typeof rawOrdered === 'object' && ((rawOrdered as any).name || (rawOrdered as any).name_en || (rawOrdered as any).product_id)
      ? [rawOrdered as OrderedItem]
      : [];
    if (fromOrdered.length > 0) {
      return fromOrdered;
    }
    const pd = (voucher as any).product_data;
    if (pd && typeof pd === 'object' && (pd.name || pd.name_en || pd.price || pd.id)) {
      return [
        {
          product_id: pd.id,
          name: pd.name || pd.name_en || 'Physical Gift Product',
          name_en: pd.name_en,
          price: pd.price ?? 0,
          quantity: Number(pd.quantity ?? 1) || 1,
          total_price: pd.total_price ?? pd.price ?? 0,
          image: pd.image ?? pd.image1 ?? null,
          currency: pd.currency || voucher.currency,
        },
      ];
    }
    return [];
  }, [voucher]);

  const physicalItemsTotal = useMemo(
    () =>
      physicalItems.reduce((sum, item) => {
        const qty = Number(item.quantity ?? 1) || 1;
        const unit = parseFloat(String(item.price ?? 0)) || 0;
        const tot = parseFloat(String(item.total_price ?? unit * qty)) || unit * qty;
        return sum + tot;
      }, 0),
    [physicalItems]
  );

  const inlineIncludedServices: Array<{ id: string; name: string; duration_minutes: number }> = useMemo(() => {
    const rawSd = (voucher.service_data ?? voucher.services?.[0]?.service_data ?? {}) as Record<string, any>;
    const rawInc = Array.isArray(rawSd.included_services) ? rawSd.included_services : [];
    return rawInc.map((c: any) => ({
      id: String(c.id ?? c.service_id ?? ''),
      name: String(c.name ?? c.service_name ?? 'Service'),
      duration_minutes: Number(c.duration_minutes ?? c.duration ?? 0) || 0,
    }));
  }, [voucher.service_data, voucher.services]);

  const packageIncludedServices = useMemo(() => {
    if (fetchedPackageDetail && fetchedPackageDetail.included_services.length > 0) {
      return fetchedPackageDetail.included_services;
    }
    if (inlineIncludedServices.length > 0) {
      return inlineIncludedServices;
    }
    return [];
  }, [fetchedPackageDetail, inlineIncludedServices]);

  const isMultiServiceVoucher = (voucher.services?.length ?? 0) > 1;

  const isExplicitPackageFlag = useMemo(() => {
    if (isMultiServiceVoucher) return false;
    const rawSd = (voucher.service_data ?? voucher.services?.[0]?.service_data ?? {}) as Record<string, any>;
    return Boolean(
      fetchedPackageDetail ||
      rawSd.is_packaged_services === true ||
      String(rawSd.is_packaged_services ?? '').toLowerCase() === 'true' ||
      rawSd.is_packaged === true ||
      String(rawSd.is_packaged ?? '').toLowerCase() === 'true' ||
      packageIncludedServices.length > 0 ||
      (Array.isArray(rawSd.included_addons) && rawSd.included_addons.length > 0) ||
      (Array.isArray(rawSd.package_addons) && rawSd.package_addons.length > 0)
    );
  }, [isMultiServiceVoucher, fetchedPackageDetail, voucher.service_data, voucher.services, packageIncludedServices.length]);

  const inlineIncludedAddons: Array<{ id: string; name: string; duration_minutes: number; price?: string | number }> = useMemo(() => {
    if (!isExplicitPackageFlag) return [];
    const rawSd = (voucher.service_data ?? voucher.services?.[0]?.service_data ?? {}) as Record<string, any>;
    const rawAddons = Array.isArray(rawSd.included_addons)
      ? rawSd.included_addons
      : Array.isArray(rawSd.package_addons)
      ? rawSd.package_addons
      : Array.isArray(rawSd.addons)
      ? rawSd.addons
      : Array.isArray(voucher.addons) && voucher.addons.length > 0
      ? voucher.addons
      : Array.isArray(voucher.services?.[0]?.addons) && (voucher.services?.[0]?.addons?.length ?? 0) > 0
      ? (voucher.services?.[0]?.addons ?? [])
      : [];
    return rawAddons.map((a: any) => ({
      id: String(a.id ?? a.addon_id ?? ''),
      name: String(a.name ?? a.addon_name ?? 'Add-on'),
      duration_minutes: Number(a.duration_minutes ?? a.addon_duration ?? a.duration ?? 0) || 0,
      price: a.price ?? a.addon_price ?? 0,
    }));
  }, [isExplicitPackageFlag, voucher.service_data, voucher.services, voucher.addons]);

  const packageIncludedAddons = useMemo(() => {
    if (!isExplicitPackageFlag) return [];
    if (fetchedPackageDetail && (fetchedPackageDetail.included_addons?.length ?? 0) > 0) {
      return fetchedPackageDetail.included_addons!;
    }
    if (inlineIncludedAddons.length > 0) {
      return inlineIncludedAddons;
    }
    return [];
  }, [isExplicitPackageFlag, fetchedPackageDetail, inlineIncludedAddons]);

  const isPackageVoucher = isExplicitPackageFlag;

  const packageName =
    voucher.service_data?.name ||
    voucher.services?.[0]?.service_data?.name ||
    fetchedPackageDetail?.name ||
    'Spa Package';

  const voucherDiscountNum = parseFloat(String(voucher.discount ?? '0')) || 0;
  const hasVoucherDiscount = voucherDiscountNum > 0;
  const voucherTotalNum = parseFloat(String(voucher.total_amount ?? '0')) || 0;

  const packageOrServicePrice = useMemo(() => {
    const fromSvcEntry = getVoucherServicePrice(voucher.services?.[0]);
    if (fromSvcEntry > 0) return fromSvcEntry;
    const fromSvcData =
      parseFloat(
        String(
          voucher.service_data?.base_price ??
          voucher.service_data?.price ??
          ''
        )
      ) || 0;
    if (fromSvcData > 0) return fromSvcData;
    const fromPkgDetail = parseFloat(String(fetchedPackageDetail?.base_price ?? '')) || 0;
    if (fromPkgDetail > 0) return fromPkgDetail;
    const totalAmt = parseFloat(String(voucher.total_amount ?? 0)) || 0;
    return Math.max(0, totalAmt - physicalItemsTotal);
  }, [voucher, fetchedPackageDetail, physicalItemsTotal]);

  const handleRedeemClick = () => {
    const serviceId = voucher.service_id || (voucher.service_data as any)?.id;
    const branchId = voucher.branch_id || voucher.branch_data?.branch_id;
    const expireDateWithTz = toZonedIsoFromLocal(voucher.expire_date);
    // Only services not yet redeemed (partial redemption) take part in availability
    const usedServiceIds = new Set<string>(
      (voucher.redemptions ?? []).flatMap((r) => (r.services ?? []).map((x) => String(x.service_id ?? '')))
    );
    const remainingServiceIds: string[] = (voucher.services ?? [])
      .map((sv) => String(sv.service_id || (sv.service_data as any)?.id || ''))
      .filter((id) => id && !usedServiceIds.has(id));

    const effectiveServiceId = remainingServiceIds[0] || serviceId;

    const promise = (branchId && effectiveServiceId)
      ? authedFetch('/uauth/api/v1/spacenter/appointment-availabilities-for-voucher/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            service_id: effectiveServiceId,
            ...(remainingServiceIds.length > 1 ? { service_ids: remainingServiceIds } : {}),
            branch_id: branchId,
            expire_date: expireDateWithTz,
            ...(isAdmin ? { include_past: true } : {}),
          }),
        })
          .then(async (r) => {
            if (!r.ok) {
              return null;
            }
            return r.json().catch(() => null);
          })
          .catch((err) => {
            console.warn('Failed to prefetch voucher availabilities:', err);
            return null;
          })
      : null;

    onRedeem?.(
      {
        ...voucher,
        invoice_number: invoiceNumber || voucher.invoice_number,
        payment_number: paymentNumber || voucher.payment_number,
      },
      promise || undefined
    );
  };

  useEffect(() => {
    if (!isRedeemed || !bookingId) return;
    const hasFullAppt = Boolean(
      voucher.booking_data &&
      (voucher.booking_data.appointment_date || voucher.booking_data.appointment_start) &&
      (voucher.booking_data.appointment_time || voucher.booking_data.appointment_end || voucher.booking_data.appointment_start)
    );
    if (hasFullAppt && fetchedBooking) {
      return;
    }
    let active = true;
    setLoadingBooking(true);
    authedFetch(`/booknpay/api/v1/bookings/${bookingId}/`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          const actualBooking = (data?.success && data?.data) ? data.data : (data?.data ?? data);
          setFetchedBooking(actualBooking);
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch booking details for redeemed voucher:', err);
      })
      .finally(() => {
        if (active) setLoadingBooking(false);
      });
    return () => {
      active = false;
    };
  }, [isRedeemed, bookingId, voucher.booking_data]);

  // Load payment links for voucher
  const fetchLinks = useCallback(() => {
    if (!voucher?.id) return;
    setLoadingLinks(true);
    paymentLinksApi.list('gift_voucher', voucher.id)
      .then((res) => {
        if (Array.isArray(res)) {
          setPaymentLinks(res);
        }
      })
      .catch((err) => {
        console.warn('Failed to load payment links for voucher:', err);
      })
      .finally(() => {
        setLoadingLinks(false);
      });
  }, [voucher?.id]);

  useEffect(() => {
    fetchLinks();
  }, [fetchLinks]);

  // Load payment records for voucher
  const fetchPayments = useCallback(() => {
    if (!voucher?.id) return;
    setLoadingPayments(true);
    authedFetch(`/booknpay/api/v1/payments?voucher_id=${voucher.id}`)
      .then((r) => r.json())
      .then((res) => {
        const items =
          res?.data?.items ??
          res?.items ??
          (Array.isArray(res?.data) ? res.data : []);
        if (Array.isArray(items)) {
          setVoucherPayments(items);
        }
      })
      .catch((err) => {
        console.warn('Failed to load payments for voucher:', err);
      })
      .finally(() => {
        setLoadingPayments(false);
      });
  }, [voucher?.id]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const refreshVoucher = useCallback(async () => {
    if (!voucher?.id) return;
    invalidateVoucherCaches();
    fetchLinks();
    fetchPayments();
    try {
      const fresh = await fetchVoucherFull<Voucher>(voucher.id, true);
      if (fresh) setVoucher(fresh);
    } catch {
      // keep current voucher state if refresh fails
    }
    onRefresh?.();
  }, [voucher?.id, fetchLinks, fetchPayments, onRefresh]);

  // A redeemed voucher also has a booking settlement payment linked via voucher_id
  // (payment_source='gift_voucher_settlement', payment_method='gift_voucher').
  // Exclude settlement payments so the voucher detail always shows its own purchase invoice & payment.
  const purchasePayments = voucherPayments.filter((p) => {
    const src = String(p?.payment_source || '').toLowerCase().trim();
    const method = String(p?.payment_method || '').toLowerCase().trim();
    const pfor = String(p?.payment_for || '').toLowerCase().trim();
    if (src === 'gift_voucher_settlement' || method === 'gift_voucher') return false;
    if (pfor && pfor !== 'gift_voucher' && pfor !== 'gift_voucher_purchase') return false;
    return true;
  });
  const latestPayment =
    purchasePayments.find((p) => Number(p?.total_amount ?? 0) >= 0) ||
    purchasePayments[0] ||
    null;
  const activePaymentLink = paymentLinks[0] || null;

  // Resolve invoice number & fetch invoice record
  const rawInvoiceNumber =
    latestPayment?.invoice_number ||
    voucher.invoice_number ||
    voucher.invoice_id ||
    (voucher.payment_data as any)?.invoice_number ||
    (voucher.payment_data as any)?.invoiceId ||
    (voucher.payment_data as any)?.data?.InvoiceId ||
    activePaymentLink?.invoice_number ||
    activePaymentLink?.invoice_id ||
    null;
  const invoiceNumber = rawInvoiceNumber ? String(rawInvoiceNumber) : null;

  // Resolve payment number (e.g. PMT/2026/10/000001)
  const rawPaymentNumber =
    latestPayment?.payment_number ||
    voucher.payment_number ||
    (voucher.payment_data as any)?.payment_number ||
    (voucher.payment_data as any)?.data?.InvoiceTransactions?.[0]?.PaymentId ||
    activePaymentLink?.payment_number ||
    null;
  const paymentNumber = rawPaymentNumber ? String(rawPaymentNumber) : null;

  // Resolve transaction ID & auth/trace code
  const transactionId =
    latestPayment?.transaction_id ||
    latestPayment?.track_id ||
    voucher.payment_data?.data?.InvoiceTransactions?.[0]?.TrackId ||
    (voucher.payment_data?.data?.InvoiceTransactions?.[0] as any)?.TransactionId ||
    (voucher.payment_data as any)?.transaction_id ||
    (voucher.payment_data as any)?.track_id ||
    (voucher as any)?.payment_id ||
    null;

  const authCode =
    latestPayment?.reference_id ||
    voucher.payment_data?.data?.InvoiceTransactions?.[0]?.AuthorizationId ||
    (voucher.payment_data as any)?.reference_id ||
    activePaymentLink?.gateway_invoice_id ||
    null;

  useEffect(() => {
    if (!invoiceNumber || invoiceNumber === '—') {
      setInvoiceRecord(null);
      return;
    }
    let cancelled = false;
    authedFetch(`/uanr/api/v1/invoices?search=${encodeURIComponent(invoiceNumber)}`)
      .then((r) => r.json())
      .then((res) => {
        if (cancelled) return;
        const items = res?.data?.items ?? res?.items ?? (Array.isArray(res?.data) ? res.data : []);
        const found = items.find((i: Record<string, any>) =>
          i.name === invoiceNumber || i.id === invoiceNumber || i.reference === invoiceNumber
        ) || items[0];
        if (found) setInvoiceRecord(found);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [invoiceNumber]);

  const effectivePaymentUrl =
    activePaymentLink?.payment_url ||
    latestPayment?.payment_url ||
    voucher.payment_url ||
    voucher.payment_data?.paymentUrl ||
    (voucher as any)?.payment_link_url ||
    null;

  const isVoucherCancelled = ['cancelled', 'canceled'].includes(String(voucher.status || '').toLowerCase().trim());
  const latestPaymentStatus = String(latestPayment?.status || '').toLowerCase().trim();
  const amountRefundedNum = Number(latestPayment?.amount_refunded ?? 0);
  const paymentTotalNum = Number(latestPayment?.total_amount ?? voucher.total_amount ?? 0);

  const isPaymentRefunded = Boolean(
    latestPaymentStatus === 'refunded' ||
    latestPaymentStatus === 'refunded_with_points' ||
    (amountRefundedNum > 0 && paymentTotalNum > 0 && amountRefundedNum + 0.0005 >= paymentTotalNum)
  );

  const isPaymentPartiallyRefunded = Boolean(
    !isPaymentRefunded && (
      latestPaymentStatus === 'partially_refunded' ||
      amountRefundedNum > 0
    )
  );

  const isPaymentCancelled = Boolean(
    !isPaymentRefunded &&
    !isPaymentPartiallyRefunded &&
    (
      latestPaymentStatus === 'cancelled' ||
      latestPaymentStatus === 'canceled' ||
      (isVoucherCancelled && !latestPayment)
    )
  );

  const splitInvoicesList: any[] = Array.isArray((voucher.payment_data as any)?.invoices)
    ? (voucher.payment_data as any).invoices
    : [];
  const hasUnpaidVoucherInvoice = Boolean(
    splitInvoicesList.some((inv: any) => {
      const st = String(inv?.status || inv?.payment_status || 'pending').toLowerCase();
      return !['paid', 'success', 'completed', 'cancelled', 'canceled', 'refunded'].includes(st);
    }) ||
    purchasePayments.some((p: any) => {
      const st = String(p?.status || '').toLowerCase();
      return ['pending', 'payment_pending', 'initiated', 'not_initiated'].includes(st);
    })
  );
  const hasUnpaidSplitInvoice =
    Boolean((voucher.payment_data as any)?.is_split_payment) &&
    (
      hasUnpaidVoucherInvoice ||
      Number((voucher.payment_data as any)?.remaining_amount ?? 0) > 0.001
    );
  const isPartialSplitPayment = Boolean(
    hasUnpaidSplitInvoice ||
    hasUnpaidVoucherInvoice ||
    (
      String((voucher.payment_data as any)?.status || '').toLowerCase() === 'partial' &&
      Number((voucher.payment_data as any)?.remaining_amount ?? 0) > 0.001
    )
  );
  const pendingBalanceDue = useMemo(() => {
    if (splitInvoicesList.length > 0) {
      const unpaidSum = splitInvoicesList.reduce((acc, inv: any) => {
        const st = String(inv?.status || inv?.payment_status || 'pending').toLowerCase();
        if (['paid', 'success', 'completed', 'cancelled', 'canceled', 'refunded'].includes(st)) return acc;
        return acc + (parseFloat(String(inv?.amount ?? 0)) || 0);
      }, 0);
      if (unpaidSum > 0) return unpaidSum;
    }
    const rem = Number((voucher.payment_data as any)?.remaining_amount ?? 0);
    if (rem > 0.001) return rem;
    return parseFloat(String(voucher.total_amount ?? 0)) || 0;
  }, [splitInvoicesList, voucher.payment_data, voucher.total_amount]);

  const isPaid = Boolean(
    !hasUnpaidVoucherInvoice &&
    !isPartialSplitPayment &&
    !isPaymentRefunded &&
    !isPaymentPartiallyRefunded &&
    !isPaymentCancelled &&
    String(voucher.status || '').toLowerCase() !== 'payment_pending' &&
    (
      latestPaymentStatus === 'success' ||
      latestPaymentStatus === 'paid' ||
      voucher.status === 'active' ||
      voucher.status === 'scheduled' ||
      voucher.status === 'partially_redeemed' ||
      voucher.status === 'redeemed' ||
      voucher.status === 'fulfilled' ||
      (!isVoucherCancelled && (
        voucher.payment_data?.isPaid ||
        (voucher.payment_data as any)?.status === 'success' ||
        (activePaymentLink && (activePaymentLink.status === 'paid' || activePaymentLink.status === 'success')) ||
        (voucher.payment_data?.data?.InvoiceStatus?.toLowerCase() === 'paid')
      ))
    )
  );

  const isPaymentPending = Boolean(
    !isPaid &&
    !isPaymentRefunded &&
    !isPaymentPartiallyRefunded &&
    !isPaymentCancelled &&
    !isVoucherCancelled &&
    (voucher.status === 'payment_pending' ||
      activePaymentLink?.status === 'pending' ||
      activePaymentLink?.status === 'active' ||
      (voucher.payment_data?.data?.InvoiceStatus?.toLowerCase() === 'pending'))
  );

  const isPaymentLinkExpired = Boolean(
    !isPaid &&
    activePaymentLink &&
    (activePaymentLink.is_expired ||
      activePaymentLink.status === 'expired' ||
      (activePaymentLink.expires_at && new Date(activePaymentLink.expires_at).getTime() <= Date.now()))
  );

  const isPending = Boolean(
    !isPaid &&
    (
      voucher.status?.toLowerCase() === 'pending' ||
      voucher.status?.toLowerCase() === 'payment_pending' ||
      voucher.status?.toLowerCase() === 'created' ||
      voucher.status?.toLowerCase().includes('pending') ||
      isPaymentPending
    )
  );

  // If the voucher object came from a stale cache as payment_pending/pending,
  // but uncached payment records or payment links show it is already paid,
  // immediately fetch the fresh voucher so status flips to active.
  const reconciledPaidVoucherIdRef = React.useRef<string | null>(null);
  useEffect(() => {
    const rawStatus = String(voucher.status || '').toLowerCase().trim();
    const isStalePendingStatus = rawStatus === 'payment_pending' || rawStatus === 'pending' || rawStatus === 'created';
    const hasSettledPayment =
      !hasUnpaidVoucherInvoice &&
      (
        latestPaymentStatus === 'success' ||
        latestPaymentStatus === 'paid' ||
        activePaymentLink?.status === 'paid' ||
        activePaymentLink?.status === 'success'
      );
    if (!isStalePendingStatus || !hasSettledPayment || !voucher.id) return;
    if (reconciledPaidVoucherIdRef.current === voucher.id) return;
    reconciledPaidVoucherIdRef.current = voucher.id;
    invalidateVoucherCaches();
    fetchVoucherFull<Voucher>(voucher.id, true)
      .then((fresh) => {
        if (fresh) setVoucher(fresh);
        onRefresh?.();
      })
      .catch(() => undefined);
  }, [voucher.id, voucher.status, latestPaymentStatus, activePaymentLink?.status, onRefresh]);

  const handleCopyPaymentUrl = async () => {
    if (!effectivePaymentUrl) return;
    try {
      await navigator.clipboard.writeText(effectivePaymentUrl);
      setCopiedPaymentUrl(true);
      setTimeout(() => setCopiedPaymentUrl(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleRenewPaymentLink = async (linkId: string) => {
    try {
      setRenewingLink(true);
      setRenewError(null);
      const renewed = await paymentLinksApi.renew(linkId);
      setPaymentLinks((prev) => [renewed, ...prev.filter((l) => l.id !== linkId)]);
      onRefresh?.();
    } catch (err) {
      setRenewError(err instanceof Error ? err.message : 'Failed to create a new payment link.');
    } finally {
      setRenewingLink(false);
    }
  };

  const handleSyncPaymentLink = async (linkId: string) => {
    try {
      setSyncingLink(true);
      const updated = await paymentLinksApi.sync(linkId);
      setPaymentLinks((prev) => prev.map((l) => (l.id === linkId ? updated : l)));
      onRefresh?.();
    } catch (err) {
      console.error('Failed to sync payment link:', err);
    } finally {
      setSyncingLink(false);
    }
  };

  const senderName = voucher.sender_data?.name || voucher.sender_details?.name || 'Customer';
  const senderPhone = voucher.sender_data?.phone_number || voucher.sender_details?.phone_number;
  const recipientPhone = voucher.recipient_phone || voucher.recipient_data?.phone_number || voucher.recipient_details?.phone_number;
  const targetSharePhone = senderPhone || recipientPhone || '';
  const paymentShareMessage = effectivePaymentUrl
    ? `Hello ${senderName}, please complete your USH Spa Gift Voucher payment of ${voucher.total_amount} ${voucher.currency} using this secure link: ${effectivePaymentUrl}`
    : '';

  const [sendingSms, setSendingSms] = useState(false);
  const [smsSent, setSmsSent] = useState(false);
  const [smsFeedback, setSmsFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleSendPaymentLinkSms = async () => {
    if (!effectivePaymentUrl) {
      setSmsFeedback({ type: 'error', message: 'Payment link is not available yet.' });
      return;
    }
    const phone = (senderPhone || targetSharePhone)?.trim();
    if (!phone) {
      setSmsFeedback({ type: 'error', message: 'Sender phone number is required to send payment SMS.' });
      return;
    }

    setSendingSms(true);
    setSmsFeedback(null);
    try {
      const smsBody = `USHSPA: مرحباً${senderName ? ` ${senderName}` : ''}، يرجى استكمال دفع قسيمة الهدايا بمبلغ ${voucher.total_amount} ${voucher.currency} عبر هذا الرابط: ${effectivePaymentUrl}`;

      await sendPaymentLinkSms({
        phone_number: phone,
        content: smsBody,
        language: 'ar',
      });
      setSmsSent(true);
      setSmsFeedback({ type: 'success', message: 'Payment link SMS sent successfully to customer.' });
      setTimeout(() => {
        setSmsSent(false);
      }, 4000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send SMS.';
      setSmsFeedback({ type: 'error', message: msg });
    } finally {
      setSendingSms(false);
    }
  };

  const vb = (voucher.booking_data && typeof voucher.booking_data === 'object') ? (voucher.booking_data as Record<string, any>) : {};
  const fb = (fetchedBooking && typeof fetchedBooking === 'object') ? (fetchedBooking as Record<string, any>) : {};
  const booking: Record<string, any> = {
    ...vb,
    ...fb,
    appointment_date: firstTruthy(fb.appointment_date, vb.appointment_date, fb.date, vb.date, fb.booking_date, vb.booking_date),
    appointment_start: firstTruthy(fb.appointment_start, vb.appointment_start, fb.appointment_datetime, vb.appointment_datetime),
    appointment_end: firstTruthy(fb.appointment_end, vb.appointment_end),
    appointment_time: firstTruthy(fb.appointment_time, vb.appointment_time, fb.time, vb.time, fb.time_slot, vb.time_slot),
    booking_number: firstTruthy(fb.booking_number, vb.booking_number, fb.booking_no, vb.booking_no),
    therapist_id: firstTruthy(
      fb.therapist_id,
      vb.therapist_id,
      fb.therapist_data?.id,
      fb.therapist_data?.therapist_id,
      vb.therapist_data?.id,
      vb.therapist_data?.therapist_id,
      Array.isArray(fb.therapist_ids) && fb.therapist_ids.length > 0 ? fb.therapist_ids[0] : null,
      Array.isArray(vb.therapist_ids) && vb.therapist_ids.length > 0 ? vb.therapist_ids[0] : null,
    ),
    therapist_name: firstTruthy(
      fb.therapist_name,
      vb.therapist_name,
      fb.therapist_data?.name,
      vb.therapist_data?.name,
      fb.therapist_data?.therapist_name,
      vb.therapist_data?.therapist_name,
      fb.therapist_data?.full_name,
      vb.therapist_data?.full_name,
    ),
    therapist_data: fb.therapist_data || vb.therapist_data || fb.therapist || vb.therapist,
    secondary_therapist_id: firstTruthy(
      fb.secondary_therapist_id,
      vb.secondary_therapist_id,
      fb.secondary_therapist_data?.id,
      fb.secondary_therapist_data?.therapist_id,
      vb.secondary_therapist_data?.id,
      vb.secondary_therapist_data?.therapist_id,
      Array.isArray(fb.therapist_ids) && fb.therapist_ids.length > 1 ? fb.therapist_ids[1] : null,
      Array.isArray(vb.therapist_ids) && vb.therapist_ids.length > 1 ? vb.therapist_ids[1] : null,
    ),
    secondary_therapist_name: firstTruthy(
      fb.secondary_therapist_name,
      vb.secondary_therapist_name,
      fb.secondary_therapist_data?.name,
      vb.secondary_therapist_data?.name,
      fb.secondary_therapist_data?.therapist_name,
      vb.secondary_therapist_data?.therapist_name,
      fb.secondary_therapist_data?.full_name,
      vb.secondary_therapist_data?.full_name,
    ),
    secondary_therapist_data: fb.secondary_therapist_data || vb.secondary_therapist_data || fb.secondary_therapist || vb.secondary_therapist,
    therapist_ids: Array.isArray(fb.therapist_ids) && fb.therapist_ids.length > 0
      ? fb.therapist_ids
      : Array.isArray(vb.therapist_ids)
      ? vb.therapist_ids
      : undefined,
    branch_name: firstTruthy(fb.branch_name, vb.branch_name, fb.branch_data?.name, vb.branch_data?.name, voucher.branch_data?.name),
    branch_data: fb.branch_data || vb.branch_data || voucher.branch_data,
    arrangement_name: firstTruthy(
      fb.service_arrangement_data?.arrangement_name,
      vb.service_arrangement_data?.arrangement_name,
      fb.arrangement_name,
      vb.arrangement_name,
      voucher.service_arrangement_data?.arrangement_name
    ),
    service_arrangement_data: fb.service_arrangement_data || vb.service_arrangement_data || voucher.service_arrangement_data,
  };

  const redeemedByName =
    booking?.customer_data?.name ||
    booking?.customer_name ||
    voucher.redeemed_by_data?.name ||
    (typeof voucher.redeemed_by === 'string' && !voucher.redeemed_by.includes('-') ? voucher.redeemed_by : null) ||
    voucher.recipient_data?.name ||
    voucher.recipient_details?.name ||
    'Guest';

  const redeemedByPhone =
    booking?.customer_data?.phone_number ||
    booking?.customer_phone ||
    voucher.redeemed_by_data?.phone_number ||
    voucher.recipient_phone ||
    voucher.recipient_data?.phone_number ||
    voucher.recipient_details?.phone_number ||
    null;

  const redeemedByEmail =
    booking?.customer_data?.email ||
    voucher.redeemed_by_data?.email ||
    voucher.recipient_data?.email ||
    voucher.recipient_details?.email ||
    null;

  const apptDateRaw = firstTruthy(
    booking?.appointment_date,
    booking?.appointment_start ? String(booking.appointment_start).split('T')[0] : null,
    booking?.appointment_datetime ? String(booking.appointment_datetime).split('T')[0] : null,
    booking?.date,
    booking?.booking_date
  );
  const apptDateFormatted = apptDateRaw ? fmtDate(apptDateRaw) : null;

  const apptStartRaw = firstTruthy(
    booking?.appointment_start,
    booking?.appointment_datetime,
    booking?.appointment_time,
    booking?.start_time,
    booking?.time
  );
  const apptEndRaw = firstTruthy(
    booking?.appointment_end,
    booking?.end_time
  );

  const apptStartFormatted = apptStartRaw ? formatTime(apptStartRaw) : null;
  const apptEndFormatted = apptEndRaw ? formatTime(apptEndRaw) : null;

  const apptTimeWindow =
    apptStartFormatted && apptEndFormatted
      ? `${apptStartFormatted} – ${apptEndFormatted}`
      : apptStartFormatted || (apptDateRaw && String(apptDateRaw).includes('T') ? formatTime(apptDateRaw) : null);

  const formatTherapistDisplayName = (tData: any, fallbackName?: any): string | null => {
    const fullFromParts = tData?.first_name
      ? `${tData.first_name} ${tData.last_name || ''}`.trim()
      : tData?.user?.first_name
      ? `${tData.user.first_name} ${tData.user.last_name || ''}`.trim()
      : null;
    return (
      firstTruthy(
        tData?.name,
        tData?.therapist_name,
        tData?.full_name,
        fullFromParts,
        tData?.user?.full_name,
        tData?.user?.name,
        typeof fallbackName === 'string' ? fallbackName : null,
      ) || null
    );
  };

  const rawPrimaryTherapistName =
    formatTherapistDisplayName(booking?.therapist_data, booking?.therapist_name) ||
    formatTherapistDisplayName(booking?.therapist) ||
    formatTherapistDisplayName(Array.isArray(booking?.therapists) ? booking.therapists[0] : null);

  const rawSecondaryTherapistName =
    formatTherapistDisplayName(booking?.secondary_therapist_data, booking?.secondary_therapist_name) ||
    formatTherapistDisplayName(booking?.secondary_therapist) ||
    formatTherapistDisplayName(Array.isArray(booking?.therapists) && booking.therapists.length > 1 ? booking.therapists[1] : null);

  const primaryTherapistId = booking?.therapist_id || null;
  const secondaryTherapistId =
    booking?.secondary_therapist_id && booking.secondary_therapist_id !== primaryTherapistId
      ? booking.secondary_therapist_id
      : null;

  useEffect(() => {
    if (!isRedeemed) return;
    let cancelled = false;
    const fetchTherapist = async (tId: string, setter: (d: Record<string, any>) => void) => {
      try {
        const res = await authedFetch(`/uauth/api/v1/therapists/${tId}/`);
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const data = json?.data ?? json;
        if (!cancelled && data && typeof data === 'object') {
          setter(data);
        }
      } catch {
        // ignore fallback lookup errors
      }
    };
    if (primaryTherapistId && !rawPrimaryTherapistName) {
      fetchTherapist(String(primaryTherapistId), setResolvedPrimaryTherapist);
    }
    if (secondaryTherapistId && !rawSecondaryTherapistName) {
      fetchTherapist(String(secondaryTherapistId), setResolvedSecondaryTherapist);
    }
    return () => {
      cancelled = true;
    };
  }, [isRedeemed, primaryTherapistId, secondaryTherapistId, rawPrimaryTherapistName, rawSecondaryTherapistName]);

  const therapistName =
    rawPrimaryTherapistName ||
    formatTherapistDisplayName(resolvedPrimaryTherapist);

  const rawResolvedSecondaryName =
    rawSecondaryTherapistName ||
    formatTherapistDisplayName(resolvedSecondaryTherapist);

  const secondaryTherapistName =
    rawResolvedSecondaryName && rawResolvedSecondaryName !== therapistName
      ? rawResolvedSecondaryName
      : null;

  const bookingBranch = booking?.branch_data?.name || booking?.branch_name || voucher.branch_data?.name;
  const bookingRoom =
    booking?.service_arrangement_data?.arrangement_name ||
    booking?.arrangement_name ||
    voucher.service_arrangement_data?.arrangement_name;

  const bookingNumber = booking?.booking_number || booking?.booking_no || (bookingId ? `BOK-${bookingId.slice(0, 8).toUpperCase()}` : null);

  const ushwebEnv = (
    process.env.NEXT_PUBLIC_USHWEB ||
    process.env.USHWEB ||
    'http://127.0.0.1:3001'
  ).trim();
  const ushwebBase = ushwebEnv.endsWith('/') ? ushwebEnv.slice(0, -1) : ushwebEnv;
  const publicToken = voucher.public_token || (voucher as any)?.token;
  const trackingUrl = publicToken
    ? `${ushwebBase}/gift/${publicToken}`
    : (voucher.payment_url || null);

  const handleCopyCode = async () => {
    if (!voucher.secret_code) return;
    try {
      await navigator.clipboard.writeText(voucher.secret_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleCopyUrl = async () => {
    if (!trackingUrl) return;
    try {
      await navigator.clipboard.writeText(trackingUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-3xl border border-border/80 bg-card shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/50 bg-muted/40 px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-foreground">
                Gift Voucher Details
                {voucher.voucher_number && (
                  <span className="ml-2 rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-primary">
                    {voucher.voucher_number}
                  </span>
                )}
              </h3>
              <p className="text-xs text-muted-foreground">
                {formatDate(voucher.created_at)}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs Bar */}
        <div className="shrink-0 flex items-center border-b border-border/40 bg-muted/20 px-6 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={cn(
              'flex items-center gap-2 py-3 px-4 text-xs font-bold border-b-2 transition -mb-px cursor-pointer',
              activeTab === 'details'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Gift className="h-3.5 w-3.5" />
            Voucher Details
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={cn(
              'flex items-center gap-2 py-3 px-4 text-xs font-bold border-b-2 transition -mb-px cursor-pointer',
              activeTab === 'payments'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <CreditCard className="h-3.5 w-3.5" />
            Payment &amp; Invoices
            {isPaid ? (
              <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                Paid
              </span>
            ) : isPaymentPending ? (
              <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                Pending
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={cn(
              'flex items-center gap-2 py-3 px-4 text-xs font-bold border-b-2 transition -mb-px cursor-pointer',
              activeTab === 'history'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <History className="h-3.5 w-3.5" />
            History &amp; Updates
            {Array.isArray(voucher.update_history) && voucher.update_history.length > 0 && (
              <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-primary/10 text-primary">
                {voucher.update_history.length}
              </span>
            )}
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1 p-6 space-y-4">
          {activeTab === 'details' ? (
            <>
              {/* Category & Status */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold', catCfg.color)}>
                  <CatIcon className="h-3.5 w-3.5" />{catCfg.label}
                </span>
                {voucher.status && (
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize', ordStatusCfg.badgeClass)}>
                    <span className={cn('h-1.5 w-1.5 rounded-full', ordStatusCfg.dotClass)} />
                    {ordStatusCfg.label}
                  </span>
                )}
                {isPaid && (
                  <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                    <CreditCard className="h-3 w-3" /> Paid
                  </span>
                )}
                {isExpired && voucher.status === 'active' && (
                  <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                    <XCircle className="h-3 w-3" /> Expired
                  </span>
                )}
                {isDeliveryScheduled && (
                  <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">
                    <Calendar className="h-3 w-3 animate-pulse" /> Scheduled
                  </span>
                )}
              </div>

              {/* Scheduled Delivery Banner if scheduled_delivery_at */}
              {voucher.scheduled_delivery_at && (
                <div className="rounded-2xl border border-sky-200 bg-sky-50/70 dark:bg-sky-950/30 dark:border-sky-850 p-4 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
                      <Calendar className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                        Scheduled Delivery (Kuwait Time)
                      </p>
                      <p className="text-sm font-extrabold text-foreground">
                        {new Date(voucher.scheduled_delivery_at).toLocaleString('en-GB', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                          timeZone: 'Asia/Kuwait',
                        })}
                      </p>
                      {Boolean(voucher.reschedule_count) && (
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Rescheduled: {voucher.reschedule_count} time(s)
                        </p>
                      )}
                    </div>
                  </div>
                  {isDeliveryScheduled && (
                    <button
                      type="button"
                      onClick={() => setShowRescheduleDeliveryModal(true)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-xs transition cursor-pointer"
                    >
                      Reschedule
                    </button>
                  )}
                </div>
              )}

              {/* Sender → Recipient */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 relative group">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">From (Sender)</p>
                    {!isRedeemed && canEditGiftVoucher && (
                      <button
                        type="button"
                        onClick={() => setShowEditModal(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary/80 transition cursor-pointer p-0.5"
                        title="Edit sender and voucher details"
                      >
                        <Pencil className="h-3 w-3" />
                        <span className="text-[10px]">Edit</span>
                      </button>
                    )}
                  </div>
                  <p className="font-bold text-sm text-foreground">{voucher.sender_data?.name || voucher.sender_details?.name || '—'}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                    <Phone className="h-3 w-3 text-primary" />
                    {voucher.sender_data?.phone_number || voucher.sender_details?.phone_number || '—'}
                  </p>
                </div>
                <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 relative group">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">To (Recipient)</p>
                    {!isRedeemed && canEditGiftVoucher && (
                      <button
                        type="button"
                        onClick={() => setShowEditModal(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary/80 transition cursor-pointer p-0.5"
                        title="Edit recipient and voucher details"
                      >
                        <Pencil className="h-3 w-3" />
                        <span className="text-[10px]">Edit</span>
                      </button>
                    )}
                  </div>
                  <p className="font-bold text-sm text-foreground">{voucher.recipient_data?.name || voucher.recipient_details?.name || '—'}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                    <Phone className="h-3 w-3 text-primary" />
                    {voucher.recipient_phone || voucher.recipient_data?.phone_number || voucher.recipient_details?.phone_number || '—'}
                  </p>
                </div>
              </div>

              {/* Ordered Items & Services */}
              {(Boolean(physicalItems.length) || Boolean(voucher.services?.length) || Boolean(voucher.service_data?.name) || Boolean(voucher.service_id) || Boolean(voucher.addons?.length)) && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                      <Package className="h-3.5 w-3.5 text-primary" />
                      Gift Items
                    </p>
                    {isAdmin && !isRedeemed && !isVoucherCancelled && !isExpired && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditModalInitialMode('add_items');
                          setShowEditModal(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/20 transition cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Add Services / Add-ons</span>
                      </button>
                    )}
                  </div>
                  <div className="space-y-3">
                    {/* Physical Products */}
                    {physicalItems.length > 0 && (
                      <div className="space-y-2">
                        {physicalItems.map((item, i) => (
                          <div key={(item as any).product_id || `phys-${i}`} className="flex items-center gap-3 rounded-xl border border-border/60 bg-card p-3">
                            {item.image && (
                              <img src={item.image} alt={item.name_en || item.name} className="h-12 w-12 rounded-lg object-cover shrink-0"
                                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-0.5">
                                <Package className="h-3 w-3" />Physical Product
                              </div>
                              <p className="font-semibold text-xs text-foreground truncate">{item.name_en || item.name || 'Item'}</p>
                              <p className="text-[11px] text-muted-foreground">
                                Qty: {item.quantity ?? 1} · {formatAmount(item.price, item.currency || voucher.currency)}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-foreground shrink-0">
                              {formatAmount(
                                hasVoucherDiscount && (item as any).discounted_price != null && (item as any).discounted_price !== ''
                                  ? (item as any).discounted_price
                                  : (item.total_price ?? item.price),
                                item.currency || voucher.currency
                              )}
                              {hasVoucherDiscount && (item as any).discounted_price != null && (item as any).discounted_price !== '' && (
                                <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                  (discounted)
                                </span>
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Service Details (including addons & extratime) */}
                    {isPackageVoucher && (voucher.service_data?.name || voucher.service_id) ? (
                      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
                        {voucher.service_data?.image && (
                          <img
                            src={voucher.service_data.image}
                            alt={packageName}
                            className="w-full h-28 object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        )}
                        <div className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-500 mb-0.5">
                                <Sparkles className="h-3 w-3" />Spa Package
                              </div>
                              <p className="font-bold text-sm text-foreground">{packageName}</p>
                            </div>
                            <span className="text-xs font-bold text-foreground shrink-0 font-mono">
                              {formatAmount(
                                hasVoucherDiscount && voucherTotalNum > 0
                                  ? voucherTotalNum
                                  : packageOrServicePrice,
                                voucher.service_data?.currency || voucher.currency
                              )}
                              {hasVoucherDiscount && (
                                <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 font-sans">
                                  (discounted)
                                </span>
                              )}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            {getVoucherTotalDuration(voucher) > 0 && (
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3 text-primary" />
                                {getVoucherTotalDuration(voucher)} min
                              </span>
                            )}
                            {voucher.branch_data?.name && (
                              <span className="flex items-center gap-1">
                                <Building className="h-3 w-3 text-muted-foreground" />
                                {normalizeBranchName(voucher.branch_data.name)}
                              </span>
                            )}
                            {voucher.service_arrangement_data?.arrangement_name && (
                              <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                                {voucher.service_arrangement_data.arrangement_name}
                              </span>
                            )}
                          </div>

                          {packageIncludedServices.length > 0 && (
                            <div className="pt-2.5 border-t border-border/50">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1">
                                <Scissors className="h-3 w-3 text-primary" />
                                Included Services ({packageIncludedServices.length})
                              </p>
                              <div className="space-y-1.5">
                                {packageIncludedServices.map((inc, idx) => (
                                  <div
                                    key={inc.id || `inc-svc-${idx}`}
                                    className="flex items-center justify-between rounded-lg border border-border/40 bg-muted/20 px-2.5 py-1.5 text-xs"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                                        {idx + 1}
                                      </span>
                                      <span className="font-medium text-foreground truncate">{inc.name}</span>
                                    </div>
                                    {inc.duration_minutes > 0 && (
                                      <span className="text-[11px] text-muted-foreground shrink-0 ml-2 flex items-center gap-1">
                                        <Clock className="h-3 w-3 text-primary/70" />
                                        {inc.duration_minutes} min
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {packageIncludedAddons.length > 0 && (
                            <div className="pt-2.5 border-t border-border/50">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1">
                                <Sparkles className="h-3 w-3 text-violet-500" />
                                Included Add-ons ({packageIncludedAddons.length})
                              </p>
                              <div className="space-y-1.5">
                                {packageIncludedAddons.map((addon, idx) => (
                                  <div
                                    key={addon.id || `inc-addon-${idx}`}
                                    className="flex items-center justify-between rounded-lg border border-border/40 bg-muted/20 px-2.5 py-1.5 text-xs"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-violet-500/10 text-[10px] font-bold text-violet-600 dark:text-violet-400">
                                        {idx + 1}
                                      </span>
                                      <span className="font-medium text-foreground truncate">{addon.name}</span>
                                    </div>
                                    {addon.duration_minutes > 0 && (
                                      <span className="text-[11px] text-muted-foreground shrink-0 ml-2 flex items-center gap-1">
                                        <Clock className="h-3 w-3 text-primary/70" />
                                        {addon.duration_minutes} min
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                    <>
                    {/* Multi-service voucher: every gifted service with its own room, extra time & add-ons */}
                    {isMultiServiceVoucher && (() => {
                      const shownAddonKeys = new Set<string>();
                      for (const sv of voucher.services || []) {
                        for (const a of sv.addons || []) {
                          const k = String((a as any).addon_id || a.id || a.name || '').trim().toLowerCase();
                          if (k) shownAddonKeys.add(k);
                        }
                      }
                      const remainingVoucherAddons = (voucher.addons || []).filter((a) => {
                        const k = String((a as any).addon_id || a.id || a.name || '').trim().toLowerCase();
                        return k && !shownAddonKeys.has(k);
                      });
                      const anyServiceHasExtraTime = (voucher.services || []).some((sv) => Number(sv.extra_time) > 0);
                      return (
                        <div className="space-y-2.5">
                          {voucher.services!.map((sv, i) => {
                            const svArr = (sv as any).service_arrangement_data;
                            const svRoomName =
                              svArr?.arrangement_name ||
                              svArr?.room ||
                              svArr?.name ||
                              voucher.service_arrangement_data?.arrangement_name ||
                              '';
                            const svDur = Number((sv.service_data as any)?.duration_minutes ?? (sv.service_data as any)?.duration ?? 0);
                            return (
                              <div key={`${sv.service_id ?? 'svc'}-${i}`} className="rounded-xl border border-border/60 bg-card p-3.5 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-500 mb-0.5">
                                      <Sparkles className="h-3 w-3" />Spa Service {i + 1}
                                    </div>
                                    <p className="font-bold text-sm text-foreground">{sv.service_data?.name || 'Service'}</p>
                                  </div>
                                  {(() => {
                                    const rawDisc = (sv as any).discounted_price;
                                    const dispPrice =
                                      hasVoucherDiscount && rawDisc != null && rawDisc !== ''
                                        ? parseFloat(String(rawDisc)) || 0
                                        : getVoucherServicePrice(sv);
                                    return dispPrice > 0 ? (
                                      <span className="text-xs font-bold text-foreground shrink-0">
                                        {formatAmount(dispPrice, sv.service_data?.currency || voucher.currency)}
                                        {hasVoucherDiscount && (
                                          <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                            (discounted)
                                          </span>
                                        )}
                                      </span>
                                    ) : null;
                                  })()}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                  {svDur > 0 && (
                                    <span className="flex items-center gap-1">
                                      <Clock className="h-3 w-3 text-primary" />{svDur} min
                                    </span>
                                  )}
                                  {voucher.branch_data?.name && (
                                    <span className="flex items-center gap-1">
                                      <Building className="h-3 w-3 text-muted-foreground" />{normalizeBranchName(voucher.branch_data.name)}
                                    </span>
                                  )}
                                  {svRoomName && (
                                    <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                                      {svRoomName}
                                    </span>
                                  )}
                                </div>
                                {Number(sv.extra_time) > 0 && (
                                  <div className="pt-2 border-t border-border/50 flex items-center justify-between text-xs">
                                    <span className="flex items-center gap-1.5 text-muted-foreground">
                                      <Timer className="h-3.5 w-3.5 text-amber-500" />
                                      <span className="font-medium text-foreground">Extra Time:</span>
                                      <span className="font-semibold text-foreground">+{sv.extra_time} min</span>
                                    </span>
                                    {Number(sv.price_for_extra_time) > 0 && (
                                      <span className="font-semibold text-foreground">
                                        {formatAmount(
                                          (hasVoucherDiscount &&
                                            ((sv as any).discounted_price_for_extra_time != null && (sv as any).discounted_price_for_extra_time !== ''
                                              ? (sv as any).discounted_price_for_extra_time
                                              : (sv as any).discounted_extra_price != null && (sv as any).discounted_extra_price !== ''
                                              ? (sv as any).discounted_extra_price
                                              : sv.price_for_extra_time) ||
                                            sv.price_for_extra_time) as any,
                                          voucher.currency
                                        )}
                                        {hasVoucherDiscount && (
                                          <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                            (discounted)
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </div>
                                )}
                                {(sv.addons?.length ?? 0) > 0 && (
                                  <div className="space-y-1.5 pt-2 border-t border-border/50">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                                      <Sparkles className="h-3 w-3 text-violet-500" />Add-ons ({sv.addons!.length})
                                    </p>
                                    {sv.addons!.map((addon, idx) => (
                                      <div key={addon.id || `a-${idx}`} className="flex items-center justify-between rounded-lg border border-border/40 bg-muted/20 px-2.5 py-1.5 text-xs">
                                        <div>
                                          <span className="font-medium text-foreground">{addon.name}</span>
                                          {(addon.duration_minutes || (addon as any).duration) ? (
                                            <span className="text-[11px] text-muted-foreground block">
                                              {addon.duration_minutes || (addon as any).duration} min
                                            </span>
                                          ) : null}
                                        </div>
                                        <span className="font-semibold text-foreground shrink-0 ml-2">
                                          {formatAmount(
                                            hasVoucherDiscount && (addon as any).discounted_price != null && (addon as any).discounted_price !== ''
                                              ? (addon as any).discounted_price
                                              : addon.price,
                                            addon.currency || voucher.currency
                                          )}
                                          {hasVoucherDiscount && (
                                            <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                              (discounted)
                                            </span>
                                          )}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {/* Fallback top-level Extra Time if not stored per-service */}
                          {!anyServiceHasExtraTime && Boolean(voucher.extra_time && Number(voucher.extra_time) > 0) && (
                            <div className="rounded-xl border border-border/60 bg-card p-3.5 flex items-center justify-between text-xs">
                              <div className="flex items-center gap-1.5 text-muted-foreground">
                                <Timer className="h-3.5 w-3.5 text-amber-500" />
                                <span className="font-medium text-foreground">Extra Time:</span>
                                <span className="font-semibold text-foreground">+{voucher.extra_time} min</span>
                              </div>
                              {voucher.price_for_extra_time && Number(voucher.price_for_extra_time) > 0 ? (
                                <span className="font-semibold text-foreground">
                                  {formatAmount(
                                    (hasVoucherDiscount
                                      ? ((voucher as any).discounted_price_for_extra_time ??
                                          (voucher.services?.[0] as any)?.discounted_price_for_extra_time ??
                                          (voucher.services?.[0] as any)?.discounted_extra_price ??
                                          voucher.price_for_extra_time)
                                      : voucher.price_for_extra_time) as any,
                                    voucher.currency
                                  )}
                                  {hasVoucherDiscount && (
                                    <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                      (discounted)
                                    </span>
                                  )}
                                </span>
                              ) : null}
                            </div>
                          )}

                          {/* Voucher-level Add-ons not already listed under an individual service */}
                          {remainingVoucherAddons.length > 0 && (
                            <div className="rounded-xl border border-border/60 bg-card p-3.5 space-y-1.5">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                                <Sparkles className="h-3 w-3 text-violet-500" />Add-ons ({remainingVoucherAddons.length})
                              </p>
                              {remainingVoucherAddons.map((addon, idx) => (
                                <div key={addon.id || `va-${idx}`} className="flex items-center justify-between rounded-lg border border-border/40 bg-muted/20 px-2.5 py-1.5 text-xs">
                                  <div>
                                    <span className="font-medium text-foreground">{addon.name}</span>
                                    {(addon.duration_minutes || (addon as any).duration) ? (
                                      <span className="text-[11px] text-muted-foreground block">
                                        {addon.duration_minutes || (addon as any).duration} min
                                      </span>
                                    ) : null}
                                  </div>
                                  <span className="font-semibold text-foreground shrink-0 ml-2">
                                    {formatAmount(
                                      hasVoucherDiscount && (addon as any).discounted_price != null && (addon as any).discounted_price !== ''
                                        ? (addon as any).discounted_price
                                        : addon.price,
                                      addon.currency || voucher.currency
                                    )}
                                    {hasVoucherDiscount && (
                                      <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                        (discounted)
                                      </span>
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {(voucher.service_data?.name || voucher.service_id) && !((voucher.services?.length ?? 0) > 1) && (
                      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
                        {voucher.service_data?.image && (
                          <img src={voucher.service_data.image} alt={voucher.service_data.name} className="w-full h-28 object-cover"
                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                        )}
                        <div className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-500 mb-0.5">
                                <Sparkles className="h-3 w-3" />Spa Service
                              </div>
                              <p className="font-bold text-sm text-foreground">{voucher.service_data?.name || 'Service'}</p>
                            </div>
                            {(packageOrServicePrice > 0 || voucher.service_data?.base_price || voucher.service_data?.price || voucher.total_amount) && (
                              <span className="text-xs font-bold text-foreground shrink-0">
                                {formatAmount(
                                  (() => {
                                    const s0 = voucher.services?.[0] as any;
                                    if (hasVoucherDiscount && s0?.discounted_price != null && s0.discounted_price !== '') {
                                      return parseFloat(String(s0.discounted_price)) || 0;
                                    }
                                    if (hasVoucherDiscount && voucherTotalNum > 0) {
                                      const addonsSum = (voucher.addons || []).reduce(
                                        (acc, a) => acc + (parseFloat(String((a as any).discounted_price ?? a.price ?? 0)) || 0),
                                        0
                                      );
                                      const extNum = parseFloat(String(voucher.price_for_extra_time ?? 0)) || 0;
                                      const derived = Math.max(0, Math.round((voucherTotalNum - addonsSum - extNum) * 1000) / 1000);
                                      if (derived > 0) return derived;
                                    }
                                    return packageOrServicePrice || voucher.service_data?.base_price || voucher.service_data?.price || voucher.total_amount;
                                  })(),
                                  voucher.service_data?.currency || voucher.currency
                                )}
                                {hasVoucherDiscount && (
                                  <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                    (discounted)
                                  </span>
                                )}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            {getVoucherTotalDuration(voucher) > 0 && (
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3 text-primary" />{getVoucherTotalDuration(voucher)} min
                              </span>
                            )}
                            {voucher.branch_data?.name && (
                              <span className="flex items-center gap-1">
                                <Building className="h-3 w-3 text-muted-foreground" />{normalizeBranchName(voucher.branch_data.name)}
                              </span>
                            )}
                            {voucher.service_arrangement_data?.arrangement_name && (
                              <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                                {voucher.service_arrangement_data.arrangement_name}
                              </span>
                            )}
                          </div>

                          {voucher.service_data?.service_types && voucher.service_data.service_types.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {voucher.service_data.service_types.map((st, idx) => (
                                <span key={st.id || `st-${idx}`} className="rounded-full bg-violet-100 dark:bg-violet-950/40 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                                  {st.name}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Extra Time */}
                          {Boolean(voucher.extra_time && Number(voucher.extra_time) > 0) && (
                            <div className="pt-2 border-t border-border/50 flex items-center justify-between text-xs">
                              <div className="flex items-center gap-1.5 text-muted-foreground">
                                <Timer className="h-3.5 w-3.5 text-amber-500" />
                                <span className="font-medium text-foreground">Extra Time:</span>
                                <span className="font-semibold text-foreground">+{voucher.extra_time} min</span>
                              </div>
                              {voucher.price_for_extra_time && Number(voucher.price_for_extra_time) > 0 ? (
                                <span className="font-semibold text-foreground">
                                  {formatAmount(
                                    (hasVoucherDiscount
                                      ? ((voucher as any).discounted_price_for_extra_time ??
                                          (voucher.services?.[0] as any)?.discounted_price_for_extra_time ??
                                          (voucher.services?.[0] as any)?.discounted_extra_price ??
                                          voucher.price_for_extra_time)
                                      : voucher.price_for_extra_time) as any,
                                    voucher.currency
                                  )}
                                  {hasVoucherDiscount && (
                                    <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                      (discounted)
                                    </span>
                                  )}
                                </span>
                              ) : null}
                            </div>
                          )}

                          {/* Add-ons */}
                          {voucher.addons && voucher.addons.length > 0 && (
                            <div className="pt-2.5 border-t border-border/50">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1">
                                <Sparkles className="h-3 w-3 text-violet-500" />Add-ons ({voucher.addons.length})
                              </p>
                              <div className="space-y-1.5">
                                {voucher.addons.map((addon, idx) => (
                                  <div key={addon.id || `addon-${idx}`} className="flex items-center justify-between rounded-lg border border-border/40 bg-muted/20 px-2.5 py-1.5 text-xs">
                                    <div>
                                      <span className="font-medium text-foreground">{addon.name}</span>
                                      {addon.duration_minutes ? (
                                        <span className="text-[11px] text-muted-foreground block">{addon.duration_minutes} min</span>
                                      ) : null}
                                    </div>
                                    <span className="font-semibold text-foreground shrink-0 ml-2">
                                      {formatAmount(
                                        hasVoucherDiscount && (addon as any).discounted_price != null && (addon as any).discounted_price !== ''
                                          ? (addon as any).discounted_price
                                          : addon.price,
                                        addon.currency || voucher.currency
                                      )}
                                      {hasVoucherDiscount && (
                                        <span className="ml-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                          (discounted)
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    </>
                    )}

                    {/* Fallback Addons if no service_data?.name */}
                    {!(voucher.service_data?.name || voucher.service_id) && voucher.addons && voucher.addons.length > 0 && (
                      <div className="rounded-xl border border-border/60 bg-card p-3 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                          <Sparkles className="h-3 w-3 text-violet-500" />Add-ons ({voucher.addons.length})
                        </p>
                        <div className="space-y-1.5">
                          {voucher.addons.map((addon, idx) => (
                            <div key={addon.id || `addon-${idx}`} className="flex items-center justify-between rounded-lg border border-border/40 bg-muted/20 px-2.5 py-1.5 text-xs">
                              <span className="font-medium text-foreground">{addon.name}</span>
                              <span className="font-semibold text-foreground shrink-0 ml-2">
                                {formatAmount(addon.price, addon.currency || voucher.currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Partial redemption history: bookings already created from this voucher */}
              {(voucher.redemptions?.length ?? 0) > 0 && (
                <div className="rounded-2xl border border-indigo-300/50 bg-indigo-50/60 dark:bg-indigo-950/20 px-4 py-3 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Redemptions ({voucher.redemptions!.length})
                  </p>
                  {voucher.redemptions!.map((r, i) => (
                    <div key={`${r.booking_id ?? 'r'}-${i}`} className="text-xs text-foreground">
                      <span className="font-semibold">{r.booking_number || (r.booking_id ? String(r.booking_id).slice(0, 8) : `Booking ${i + 1}`)}</span>
                      <span className="text-muted-foreground">
                        {' — '}
                        {(r.services ?? []).map((sv) => sv.service_name || 'Service').join(' + ')}
                      </span>
                    </div>
                  ))}
                  {isPartiallyRedeemed && (
                    <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                      {voucher.remaining_service_ids?.length ?? 0} service(s) still available to redeem.
                    </p>
                  )}
                </div>
              )}

              {/* Under Ordered Items: Gift Message */}
              {voucher.gift_message ? (
                <div className="flex items-start gap-3 rounded-2xl border border-border/60 bg-gradient-to-br from-rose-50/60 to-pink-50/40 dark:from-rose-950/20 dark:to-pink-950/10 px-4 py-3 relative group">
                  <MessageSquare className="h-4 w-4 mt-0.5 shrink-0 text-rose-400" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Gift Message</p>
                      {!isRedeemed && canEditGiftVoucher && (
                        <button
                          type="button"
                          onClick={() => setShowEditModal(true)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary/80 transition cursor-pointer p-0.5"
                          title="Edit gift message"
                        >
                          <Pencil className="h-3 w-3" />
                          <span className="text-[10px]">Edit</span>
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-foreground leading-relaxed italic">&ldquo;{voucher.gift_message}&rdquo;</p>
                  </div>
                </div>
              ) : !isRedeemed && canEditGiftVoucher ? (
                <div className="flex items-center justify-between rounded-2xl border border-dashed border-border/80 bg-muted/10 px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <MessageSquare className="h-3.5 w-3.5 text-muted-foreground/60" />
                    <span>No gift message attached.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEditModal(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Add Message</span>
                  </button>
                </div>
              ) : null}

              {/* Delivery Status — only when the voucher actually contains products */}
              {Boolean(voucher.ordered_items?.length) && (
                <div className="rounded-xl border border-border/60 bg-muted/20 p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Delivery Status</span>
                    </div>
                    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold', delCfg.badgeClass)}>
                      <span className={cn('h-1.5 w-1.5 rounded-full', delCfg.dotClass)} />
                      {voucher.delivery_status_label || delCfg.label}
                    </span>
                  </div>
                </div>
              )}

              {/* Delivery Address */}
              {(isPhysical || voucher.delivery_address) && (
                <div className="rounded-xl border border-border/60 bg-muted/20 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary shrink-0" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Delivery Address</span>
                  </div>
                  {voucher.delivery_address ? (
                    <div className="space-y-2">
                      <p className="font-semibold text-foreground leading-snug">
                        {formatAddressPreview(voucher.delivery_address)}
                      </p>
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        {voucher.delivery_address.area && (
                          <div className="rounded-lg border border-border/50 bg-card p-2">
                            <span className="text-[9px] uppercase font-bold text-muted-foreground block">Area</span>
                            <span className="font-medium text-foreground">{voucher.delivery_address.area}</span>
                          </div>
                        )}
                        {voucher.delivery_address.city && (
                          <div className="rounded-lg border border-border/50 bg-card p-2">
                            <span className="text-[9px] uppercase font-bold text-muted-foreground block">City</span>
                            <span className="font-medium text-foreground">{voucher.delivery_address.city}</span>
                          </div>
                        )}
                        {voucher.delivery_address.block && (
                          <div className="rounded-lg border border-border/50 bg-card p-2">
                            <span className="text-[9px] uppercase font-bold text-muted-foreground block">Block</span>
                            <span className="font-medium text-foreground">{voucher.delivery_address.block}</span>
                          </div>
                        )}
                        {voucher.delivery_address.street && (
                          <div className="rounded-lg border border-border/50 bg-card p-2">
                            <span className="text-[9px] uppercase font-bold text-muted-foreground block">Street</span>
                            <span className="font-medium text-foreground">{voucher.delivery_address.street}</span>
                          </div>
                        )}
                        {voucher.delivery_address.building && (
                          <div className="rounded-lg border border-border/50 bg-card p-2">
                            <span className="text-[9px] uppercase font-bold text-muted-foreground block">Building</span>
                            <span className="font-medium text-foreground">{voucher.delivery_address.building}</span>
                          </div>
                        )}
                        {(voucher.delivery_address.floor || voucher.delivery_address.apartment) && (
                          <div className="rounded-lg border border-border/50 bg-card p-2">
                            <span className="text-[9px] uppercase font-bold text-muted-foreground block">Floor / Apt</span>
                            <span className="font-medium text-foreground">
                              {[voucher.delivery_address.floor && `Fl: ${voucher.delivery_address.floor}`, voucher.delivery_address.apartment && `Apt: ${voucher.delivery_address.apartment}`].filter(Boolean).join(', ')}
                            </span>
                          </div>
                        )}
                      </div>
                      {voucher.delivery_address.notes && (
                        <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800/40 p-2 text-xs">
                          <span className="text-[9px] uppercase font-bold text-amber-700 dark:text-amber-400 block">Notes</span>
                          <p className="text-foreground italic mt-0.5">&ldquo;{voucher.delivery_address.notes}&rdquo;</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No delivery address set</p>
                  )}
                </div>
              )}

              {/* Redeemed Booking Details Card */}
              {isRedeemed && (
                <div className="rounded-2xl border border-violet-200/60 dark:border-violet-800/40 bg-gradient-to-br from-violet-50/70 via-card to-indigo-50/50 dark:from-violet-950/30 dark:via-card dark:to-indigo-950/20 p-4 space-y-3.5 shadow-xs">
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-2 border-b border-violet-200/40 dark:border-violet-800/30 pb-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="grid h-8 w-8 place-items-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
                        <CheckCircle2 className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-extrabold text-foreground tracking-tight">Redeemed Booking Details</h3>
                        <p className="text-[10px] text-muted-foreground">Voucher has been redeemed for an appointment</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                        <Star className="h-2.5 w-2.5 fill-violet-500 text-violet-500" /> Redeemed
                      </span>
                      {booking?.status && (
                        <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold bg-primary/10 text-primary capitalize">
                          {booking.status}
                        </span>
                      )}
                    </div>
                  </div>

                  {loadingBooking ? (
                    <div className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
                      Loading appointment details…
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Grid of Key Redemption & Booking Info */}
                      <div className="grid grid-cols-2 gap-2.5">
                        {/* Who Redeemed */}
                        <div className="flex flex-col gap-1 rounded-xl bg-background/80 dark:bg-background/40 border border-violet-200/30 dark:border-violet-800/30 p-2.5">
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <User className="h-3 w-3 text-violet-500" />
                            <span className="text-[10px] font-bold uppercase tracking-wider">Redeemed By</span>
                          </div>
                          <p className="text-xs font-bold text-foreground truncate">{redeemedByName}</p>
                          {redeemedByPhone && (
                            <p className="text-[10px] text-muted-foreground flex items-center gap-1 font-mono">
                              <Phone className="h-2.5 w-2.5" />{redeemedByPhone}
                            </p>
                          )}
                          {redeemedByEmail && (
                            <p className="text-[10px] text-muted-foreground truncate">
                              {redeemedByEmail}
                            </p>
                          )}
                        </div>

                        {/* Redemption Time */}
                        <div className="flex flex-col gap-1 rounded-xl bg-background/80 dark:bg-background/40 border border-violet-200/30 dark:border-violet-800/30 p-2.5">
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <Clock className="h-3 w-3 text-violet-500" />
                            <span className="text-[10px] font-bold uppercase tracking-wider">Redeemed At</span>
                          </div>
                          <p className="text-xs font-bold text-foreground">
                            {voucher.redeemed_at ? formatDateTime(voucher.redeemed_at) : '—'}
                          </p>
                          {bookingNumber && (
                            <p className="text-[10px] text-muted-foreground flex items-center gap-1 font-mono mt-auto">
                              <Hash className="h-2.5 w-2.5" />{bookingNumber}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Appointment Schedule & Therapist Box */}
                      <div className="rounded-xl bg-background/80 dark:bg-background/40 border border-violet-200/30 dark:border-violet-800/30 p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary shrink-0">
                              <Calendar className="h-4 w-4" />
                            </div>
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Appointment Schedule</p>
                              <p className="text-xs font-extrabold text-foreground">
                                {apptDateFormatted || 'Scheduled Appointment'}
                              </p>
                            </div>
                          </div>
                          {apptTimeWindow && (
                            <div className="text-right">
                              <span className="inline-flex items-center gap-1 rounded-lg bg-primary/10 text-primary px-2.5 py-1 text-xs font-bold font-mono">
                                <Clock className="h-3 w-3" />
                                {apptTimeWindow}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border/40 text-[11px]">
                          <div>
                            <span className="text-[10px] text-muted-foreground uppercase font-bold block">Date & Time</span>
                            <span className="font-semibold text-foreground flex items-center gap-1.5 mt-0.5">
                              <CalendarDays className="h-3.5 w-3.5 text-primary shrink-0" />
                              {apptDateFormatted || '—'}
                              {apptTimeWindow ? ` • ${apptTimeWindow}` : ''}
                            </span>
                          </div>
                          {(bookingBranch || bookingRoom) && (
                            <div>
                              <span className="text-[10px] text-muted-foreground uppercase font-bold block">Location</span>
                              <span className="font-semibold text-foreground flex items-center gap-1.5 mt-0.5 truncate">
                                <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                {[bookingBranch, bookingRoom].filter(Boolean).join(' • ')}
                              </span>
                            </div>
                          )}
                          {(therapistName || secondaryTherapistName) && (
                            <div className="col-span-1 sm:col-span-2 pt-1 border-t border-border/20">
                              {therapistName && secondaryTherapistName ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <div>
                                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">Primary Therapist</span>
                                    <span className="font-semibold text-foreground flex items-center gap-1.5 mt-0.5">
                                      <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" /> {therapistName}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">Secondary Therapist</span>
                                    <span className="font-semibold text-foreground flex items-center gap-1.5 mt-0.5">
                                      <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" /> {secondaryTherapistName}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <span className="text-[10px] text-muted-foreground uppercase font-bold block">Therapist</span>
                                  <span className="font-semibold text-foreground flex items-center gap-1.5 mt-0.5">
                                    <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" /> {therapistName || secondaryTherapistName}
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Voucher Code & Tracking QR Code in one row (two cards) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Card 1: Voucher Code */}
                <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Voucher Code</span>
                    </div>
                    {voucher.secret_code && (
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="grid h-7 w-7 place-items-center rounded-lg hover:bg-primary/10 text-primary transition cursor-pointer"
                        title="Copy Voucher Code"
                      >
                        {copiedCode ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                  <div className="my-auto py-1">
                    <p className="font-mono font-extrabold text-base sm:text-lg text-primary tracking-wider break-all">
                      {voucher.secret_code || '—'}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Redemption &amp; verification code
                    </p>
                  </div>
                </div>

                {/* Card 2: QR Code with Tracking URL copy icon */}
                <div className="rounded-2xl border border-border/80 bg-muted/20 p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <QrCode className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tracking QR Code</span>
                    </div>
                    {trackingUrl && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleCopyUrl}
                          className="grid h-7 w-7 place-items-center rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
                          title="Copy Tracking URL"
                        >
                          {copiedUrl ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                        </button>
                        <a
                          href={trackingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="grid h-7 w-7 place-items-center rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
                          title="Open Tracking Page"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </div>
                    )}
                  </div>

                  {trackingUrl ? (
                    <div className="flex items-center gap-3 my-auto py-1">
                      <div className="p-2 bg-white rounded-xl shadow-xs border border-border/50 shrink-0">
                        <QRCodeSVG
                          value={trackingUrl}
                          size={64}
                          level="M"
                          includeMargin={false}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-bold text-foreground">Scan or Copy Link</p>
                        <p className="text-[11px] text-muted-foreground leading-snug">
                          Click the copy icon to share the tracking link or scan with camera.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="my-auto py-2 text-center text-xs text-muted-foreground">
                      No tracking token available
                    </div>
                  )}
                </div>
              </div>

              {/* Created, Expires & Created By */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-muted/20 p-3 text-xs">
                  <Calendar className="h-4 w-4 text-sky-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Created</p>
                    <p className="font-semibold text-foreground truncate">{formatDate(voucher.created_at)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-muted/20 p-3 text-xs">
                  <Clock className="h-4 w-4 text-rose-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Expires</p>
                    <p className={cn('font-semibold truncate', isExpired ? 'text-rose-600 dark:text-rose-400' : 'text-foreground')}>
                      {formatDate(voucher.expire_date)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-muted/20 p-3 text-xs">
                  <UserCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Created By</p>
                    {(() => {
                      const creator = resolveVoucherCreator(voucher, employeeMap);
                      return (
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <p className="font-semibold text-foreground truncate" title={creator.name}>
                            {creator.name}
                          </p>
                          {creator.role && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium bg-primary/10 text-primary border border-primary/20">
                              {creator.role}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Activated At & Referred By (only when present) */}
              {(voucher.activation_datetime || voucher.referenced_by_name) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {voucher.activation_datetime && (
                    <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-muted/20 p-3 text-xs">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Activated</p>
                        <p className="font-semibold text-foreground truncate">{formatDate(voucher.activation_datetime)}</p>
                      </div>
                    </div>
                  )}
                  {voucher.referenced_by_name && (
                    <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-muted/20 p-3 text-xs">
                      <Link2 className="h-4 w-4 text-violet-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Referred By</p>
                        <p className="font-semibold text-foreground truncate" title={voucher.referenced_by_name}>
                          {voucher.referenced_by_name}
                          {voucher.referral_number ? ` (#${voucher.referral_number})` : ''}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : activeTab === 'payments' ? (
            /* ── TAB 2: PAYMENT & INVOICES ── */
            <div className="space-y-4">
              {/* 1. Description & Billing Summary Card */}
              <div className="rounded-2xl border border-violet-200/60 dark:border-violet-800/40 bg-gradient-to-br from-violet-50/40 via-card to-card dark:from-violet-950/20 p-5 space-y-4 shadow-xs">
                {/* Itemized breakdown (shown first) */}
                <div className="space-y-2.5 pb-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
                    <span>Description</span>
                    <span>Amount</span>
                  </div>

                  {isPackageVoucher && (voucher.service_data?.name || voucher.service_id) ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-foreground">{packageName}</span>
                        <span className="font-bold font-mono text-foreground">
                          {formatAmount(packageOrServicePrice, voucher.currency)}
                        </span>
                      </div>
                      {packageIncludedServices.length > 0 && (
                        <div className="ml-1 pl-3 border-l-2 border-violet-500/30 space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Included Services ({packageIncludedServices.length})
                          </p>
                          {packageIncludedServices.map((inc, sIdx) => (
                            <div
                              key={inc.id || `pay-inc-${sIdx}`}
                              className="flex items-center justify-between text-xs text-foreground/85"
                            >
                              <span className="flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-violet-500/60 shrink-0" />
                                <span>{inc.name}</span>
                              </span>
                              {inc.duration_minutes > 0 && (
                                <span className="text-[11px] text-muted-foreground shrink-0">
                                  {inc.duration_minutes} min
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {packageIncludedAddons.length > 0 && (
                        <div className="ml-1 pl-3 border-l-2 border-violet-500/30 space-y-1 mt-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Included Add-ons ({packageIncludedAddons.length})
                          </p>
                          {packageIncludedAddons.map((addon, aIdx) => (
                            <div
                              key={addon.id || `pay-inc-addon-${aIdx}`}
                              className="flex items-center justify-between text-xs text-foreground/85"
                            >
                              <span className="flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-violet-500/60 shrink-0" />
                                <span>{addon.name}</span>
                              </span>
                              {addon.duration_minutes > 0 && (
                                <span className="text-[11px] text-muted-foreground shrink-0">
                                  {addon.duration_minutes} min
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (voucher.services?.length ?? 0) > 1 ? (
                    voucher.services!.map((sv, si) => (
                      <React.Fragment key={`inv-${si}`}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-foreground">{sv.service_data?.name || `Service ${si + 1}`}</span>
                          <span className="font-semibold">{formatAmount(getVoucherServicePrice(sv), voucher.currency)}</span>
                        </div>
                        {Number(sv.extra_time) > 0 && (
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>+ Extra Minutes (+{sv.extra_time}m)</span>
                            <span>+{formatAmount(sv.price_for_extra_time || 0, voucher.currency)}</span>
                          </div>
                        )}
                        {(sv.addons ?? []).map((a, i) => (
                          <div key={`inv-${si}-a${i}`} className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>+ Add-on: {a.name}</span>
                            <span>+{formatAmount(a.price, a.currency || voucher.currency)}</span>
                          </div>
                        ))}
                      </React.Fragment>
                    ))
                  ) : (voucher.service_data?.name || voucher.service_id || physicalItems.length === 0) ? (
                    <>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">
                          {voucher.service_data?.name || (isDigital ? (voucher.digital_product_data?.title || 'Digital Gift Item') : (isPhysical ? 'Gift Voucher / Physical Products' : 'Gift Voucher'))}
                        </span>
                        <span className="font-semibold">
                          {formatAmount(packageOrServicePrice || voucher.service_data?.base_price || voucher.service_data?.price || voucher.total_amount, voucher.currency)}
                        </span>
                      </div>
                      {Boolean(voucher.extra_time && Number(voucher.extra_time) > 0) && (
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>+ Extra Minutes (+{voucher.extra_time}m)</span>
                          <span>+{formatAmount(voucher.price_for_extra_time || 0, voucher.currency)}</span>
                        </div>
                      )}
                      {voucher.addons && voucher.addons.map((a, i) => (
                        <div key={i} className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>+ Add-on: {a.name}</span>
                          <span>+{formatAmount(a.price, a.currency || voucher.currency)}</span>
                        </div>
                      ))}
                    </>
                  ) : null}

                  {physicalItems.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-border/30">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <Package className="h-3 w-3 text-primary" />
                        Physical Product Items ({physicalItems.length})
                      </p>
                      {physicalItems.map((item, idx) => {
                        const qty = Number(item.quantity ?? 1) || 1;
                        const unitPrice = parseFloat(String(item.price ?? 0)) || 0;
                        const lineTotal = parseFloat(String(item.total_price ?? unitPrice * qty)) || unitPrice * qty;
                        return (
                          <div key={item.product_id || `pay-prod-${idx}`} className="flex items-center justify-between text-xs">
                            <span className="font-medium text-foreground">
                              {item.name_en || item.name || 'Product Item'}
                              {qty > 1 ? <span className="text-muted-foreground ml-1">(×{qty})</span> : null}
                            </span>
                            <span className="font-semibold font-mono text-foreground">
                              {formatAmount(lineTotal, item.currency || voucher.currency)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {Number(voucher.discount) > 0 && (
                    <div className="space-y-1.5 pt-1.5 border-t border-border/30">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Subtotal</span>
                        <span className="font-mono font-semibold text-foreground">
                          {formatAmount(
                            (parseFloat(String(voucher.total_amount ?? 0)) || 0) +
                              (parseFloat(String(voucher.discount ?? 0)) || 0),
                            voucher.currency,
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
                        <span className="flex items-center gap-1.5 flex-wrap">
                          <span>Discount</span>
                          {voucher.discount_requested_by && (
                            <span className="text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded">
                              By: {voucher.discount_requested_by}
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-semibold">-{formatAmount(voucher.discount, voucher.currency)}</span>
                      </div>
                    </div>
                  )}

                  <div className="pt-2.5 mt-1 border-t border-border/50 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-extrabold text-foreground">
                      <span>{Number(voucher.discount) > 0 ? 'Final Total' : 'Total Price'}</span>
                      <span className="font-mono text-sm text-violet-600 dark:text-violet-400">
                        {formatAmount(voucher.total_amount, voucher.currency)}
                      </span>
                    </div>
                    {Number(voucher.discount) > 0 && (
                      <div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          Non-refundable (Discounted Gift Voucher)
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Billed To & Issue Date section (shown after description) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border/40 text-xs">
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase font-semibold">Billed To</p>
                    <p className="font-bold truncate mt-0.5">
                      {voucher.sender_data?.name || voucher.sender_details?.name || voucher.recipient_data?.name || 'Customer'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase font-semibold">Issue Date</p>
                    <p className="font-medium mt-0.5">{formatDate(voucher.created_at)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase font-semibold">Total Amount</p>
                    <p className="font-extrabold text-violet-600 dark:text-violet-400 mt-0.5">
                      {formatAmount(voucher.total_amount, voucher.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase font-semibold">Balance Due</p>
                    <p className="font-bold mt-0.5 text-foreground">
                      {isPaid
                        ? formatAmount(0, voucher.currency)
                        : formatAmount(pendingBalanceDue, voucher.currency)}
                    </p>
                  </div>
                </div>
              </div>

              {/* 2. Payment Transaction Record (1 card for single payment, 2 cards for split payment) */}
              {(() => {
                const rawCards: any[] =
                  splitInvoicesList.length > 0
                    ? splitInvoicesList
                    : Array.isArray((voucher.payment_data as any)?.split_payments) &&
                      (voucher.payment_data as any).split_payments.length > 0
                    ? (voucher.payment_data as any).split_payments
                    : purchasePayments.length > 1
                    ? purchasePayments.map((p: any, i: number) => ({
                        leg: i + 1,
                        split_leg: i + 1,
                        invoice_number: p.invoice_number,
                        payment_id: p.id,
                        payment_number: p.payment_number,
                        payment_provider: p.payment_provider,
                        payment_method: p.payment_method,
                        status: ['success', 'paid'].includes(String(p.status || '').toLowerCase()) ? 'paid' : 'pending',
                        amount: p.total_amount,
                        currency: p.currency || voucher.currency,
                        transaction_id: p.transaction_id || p.reference_id,
                        reference_id: p.reference_id,
                        track_id: p.track_id,
                        payment_url: p.payment_url,
                        paid_at: p.paid_at,
                      }))
                    : [
                        {
                          invoice_number: invoiceNumber,
                          payment_number: paymentNumber,
                          payment_provider:
                            latestPayment?.payment_provider ||
                            voucher.payment_provider ||
                            voucher.payment_data?.data?.InvoiceTransactions?.[0]?.PaymentGateway ||
                            activePaymentLink?.gateway ||
                            activePaymentLink?.provider ||
                            'MyFatoorah',
                          payment_method:
                            latestPayment?.payment_method ||
                            (voucher.payment_data?.data?.InvoiceTransactions?.[0]?.TransactionStatus
                              ? 'Card / Online'
                              : activePaymentLink
                              ? 'Payment Link'
                              : '—'),
                          amount: voucher.total_amount,
                          currency: voucher.currency,
                          status: isPaymentRefunded
                            ? 'refunded'
                            : isPaymentPartiallyRefunded
                            ? 'partially_refunded'
                            : isPaymentCancelled
                            ? 'cancelled'
                            : isPaid
                            ? 'paid'
                            : voucher.status === 'payment_pending'
                            ? 'payment_pending'
                            : 'pending',
                          transaction_id: transactionId,
                          track_id: authCode,
                          payment_url: effectivePaymentUrl,
                          paid_at:
                            latestPayment?.paid_at ||
                            voucher.payment_data?.data?.InvoiceTransactions?.[0]?.TransactionDate ||
                            (voucher as any).paid_at ||
                            activePaymentLink?.paid_at ||
                            null,
                          payment_link_id: activePaymentLink?.id || null,
                        },
                      ];

                const isSplitCards =
                  Boolean((voucher.payment_data as any)?.is_split_payment) &&
                  rawCards.some((c: any) => c?.invoice_role === 'split_payment' || c?.split_leg != null);

                return (
                  <div className="space-y-3">
                    {rawCards.map((card: any, cIdx: number) => {
                      const cInvNum = String(card?.invoice_number || '').trim();
                      const cInvId = card?.invoice_id ? String(card.invoice_id) : null;
                      const cPmtId = card?.payment_id ? String(card.payment_id) : null;
                      const cPmtNum = String(card?.payment_number || '').trim();
                      const cRole = String(card?.invoice_role || 'standard').toLowerCase();
                      const isSuppCard = cRole === 'additional_service';
                      const cAmt = Number(card?.amount ?? voucher.total_amount ?? 0) || 0;
                      const cCurr = String(card?.currency || voucher.currency || 'KWD');
                      const cStatusRaw = String(card?.status || card?.payment_status || 'pending').toLowerCase();
                      const cIsPaid = cStatusRaw === 'paid' || cStatusRaw === 'success' || cStatusRaw === 'completed';
                      const cIsRefunded = cStatusRaw.includes('refund');
                      const cIsCancelled = cStatusRaw === 'cancelled' || cStatusRaw === 'canceled';
                      const cProv = String(card?.payment_provider || '—');
                      const cMethod = String(card?.payment_method || '—');
                      const cTxn = String(card?.transaction_id || card?.reference_id || '').trim();
                      const cTrace = String(card?.track_id || card?.reference_id || '').trim();
                      const matchedCardLink =
                        paymentLinks.find((l) => {
                          if (card?.payment_link_id && String(l.id) === String(card.payment_link_id)) return true;
                          if (cInvNum && l.invoice_number && String(l.invoice_number).trim() === cInvNum) return true;
                          if (card?.split_leg && l.split_leg === Number(card.split_leg)) return true;
                          return false;
                        }) || (!isSplitCards && !isSuppCard && rawCards.length === 1 ? activePaymentLink : null);
                      const cUrl = String(card?.payment_url || matchedCardLink?.payment_url || '').trim();
                      const txnKey = `v-txn-${cIdx}`;
                      const traceKey = `v-trace-${cIdx}`;
                      const linkKey = `v-link-${cIdx}`;
                      const cShareMsg = cUrl
                        ? `Hello${voucher.sender_data?.name ? ` ${voucher.sender_data.name}` : ''}, please complete your USH Spa Gift Voucher payment (${cAmt.toFixed(3)} ${cCurr}) using this link: ${cUrl}`
                        : '';

                      return (
                        <div
                          key={card?.invoice_id || card?.payment_id || cIdx}
                          className="rounded-2xl border border-border/60 bg-muted/20 p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <CreditCard className="h-4 w-4 text-primary" />
                              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                Payment Transaction Record
                              </h4>
                              {isSuppCard ? (
                                <span className="rounded-md bg-violet-100 dark:bg-violet-950/50 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                  Additional Charges
                                </span>
                              ) : isSplitCards ? (
                                <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                                  Split {card?.split_leg ?? card?.leg ?? cIdx + 1}/2
                                </span>
                              ) : rawCards.length > 1 ? (
                                <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-bold text-foreground">
                                  Original Invoice
                                </span>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-2">
                              {!cIsPaid && !cIsRefunded && !cIsCancelled && !isVoucherCancelled && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPaymentTarget({
                                      amount: cAmt,
                                      invoiceId: cInvId,
                                      invoiceNumber: cInvNum || null,
                                      supplementaryPaymentId: isSuppCard ? cPmtId : null,
                                      allowSplit: !isSuppCard && rawCards.length === 1,
                                    });
                                    setShowMakePaymentModal(true);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition cursor-pointer"
                                >
                                  <CreditCard className="h-3 w-3" />
                                  <span>Make Payment</span>
                                </button>
                              )}
                              <span
                                className={cn(
                                  'rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase',
                                  cIsRefunded
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                    : cIsCancelled
                                    ? 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                                    : cIsPaid
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                )}
                              >
                                {cIsRefunded
                                  ? 'REFUNDED'
                                  : cIsCancelled
                                  ? 'CANCELLED'
                                  : cIsPaid
                                  ? 'PAID'
                                  : 'PENDING'}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                            <div className="rounded-xl bg-card border border-border/40 p-2.5">
                              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                                Invoice Number
                              </p>
                              <div className="mt-1">
                                {cInvNum ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedInvoicePopup({
                                        invoiceNumber: cInvNum,
                                        paymentNumber: cPmtNum || null,
                                        amount: cAmt,
                                        currency: cCurr,
                                        status: cIsPaid ? 'completed' : cStatusRaw,
                                        paymentMethod: cMethod !== '—' ? cMethod : null,
                                        paymentProvider: cProv !== '—' ? cProv : null,
                                        transactionId: cTxn || null,
                                        traceId: cTrace || null,
                                        paidAt: card?.paid_at ? String(card.paid_at) : null,
                                      });
                                      setShowInvoiceModal(true);
                                    }}
                                    className="inline-flex items-center gap-1 font-mono text-xs font-bold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
                                    title="View invoice details"
                                  >
                                    <span className="truncate">{cInvNum}</span>
                                    <Eye className="h-3 w-3 shrink-0" />
                                  </button>
                                ) : (
                                  <p className="font-mono text-xs font-semibold text-muted-foreground">Pending</p>
                                )}
                              </div>
                            </div>

                            <div className="rounded-xl bg-card border border-border/40 p-2.5">
                              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                                Payment Number
                              </p>
                              <p className="font-mono text-xs font-semibold text-foreground mt-1 truncate">
                                {cPmtNum || (cIsPaid ? 'Settled' : 'Pending')}
                              </p>
                            </div>

                            <div className="rounded-xl bg-card border border-border/40 p-2.5">
                              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                                Amount
                              </p>
                              <p className="font-mono text-xs font-extrabold text-primary mt-1 truncate">
                                {formatAmount(cAmt, cCurr)}
                              </p>
                            </div>

                            <div className="rounded-xl bg-card border border-border/40 p-2.5">
                              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                                Payment Provider
                              </p>
                              <p className="font-semibold text-foreground capitalize mt-1 truncate">
                                {cProv.replace(/_/g, ' ')}
                              </p>
                            </div>

                            <div className="rounded-xl bg-card border border-border/40 p-2.5">
                              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                                Payment Method
                              </p>
                              <p className="font-mono text-xs font-semibold text-foreground mt-1 truncate">
                                {cMethod}
                              </p>
                            </div>

                            <div className="rounded-xl bg-card border border-border/40 p-2.5">
                              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                                Status
                              </p>
                              <div className="mt-1">
                                <span
                                  className={cn(
                                    'inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                                    cIsRefunded
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                      : cIsCancelled
                                      ? 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                                      : cIsPaid
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                  )}
                                >
                                  {cIsRefunded ? 'REFUNDED' : cIsCancelled ? 'CANCELLED' : cIsPaid ? 'PAID' : 'PENDING'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div className="rounded-xl bg-card border border-border/40 p-2.5">
                              <div className="flex items-center justify-between">
                                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Transaction / Ref ID</p>
                                {Boolean(cTxn) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(cTxn);
                                      setCopiedType(txnKey);
                                      setTimeout(() => setCopiedType(null), 2000);
                                    }}
                                    className="text-muted-foreground hover:text-foreground transition cursor-pointer p-0.5"
                                    title="Copy transaction ID"
                                  >
                                    {copiedType === txnKey ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                                  </button>
                                )}
                              </div>
                              <p className="font-mono text-xs font-semibold text-foreground mt-0.5 truncate">
                                {cTxn || (cIsPaid ? 'Settled' : 'Generated upon settlement')}
                              </p>
                            </div>

                            <div className="rounded-xl bg-card border border-border/40 p-2.5">
                              <div className="flex items-center justify-between">
                                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Trace / Auth Code</p>
                                {Boolean(cTrace) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(cTrace);
                                      setCopiedType(traceKey);
                                      setTimeout(() => setCopiedType(null), 2000);
                                    }}
                                    className="text-muted-foreground hover:text-foreground transition cursor-pointer p-0.5"
                                    title="Copy authorization/trace code"
                                  >
                                    {copiedType === traceKey ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                                  </button>
                                )}
                              </div>
                              <p className="font-mono text-xs font-semibold text-foreground mt-0.5 truncate">
                                {cTrace || '—'}
                              </p>
                            </div>
                          </div>

                          {Boolean(card?.paid_at) && (
                            <div className="rounded-xl bg-card border border-border/40 px-3 py-2 text-xs flex items-center justify-between text-muted-foreground">
                              <span>Paid Timestamp:</span>
                              <span className="font-medium text-foreground">{formatDateTime(String(card.paid_at))}</span>
                            </div>
                          )}

                          {Boolean(cUrl) && (
                            <div className="rounded-xl bg-card border border-border/40 p-3 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <QrCode className="h-3.5 w-3.5 text-primary" />
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    Customer Payment Link
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(cUrl);
                                      setCopiedType(linkKey);
                                      setTimeout(() => setCopiedType(null), 2000);
                                    }}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:bg-primary/10 px-2 py-0.5 rounded-lg transition cursor-pointer"
                                  >
                                    {copiedType === linkKey ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                                    <span>{copiedType === linkKey ? 'Copied' : 'Copy URL'}</span>
                                  </button>
                                  <a
                                    href={cUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:bg-primary/10 px-2 py-0.5 rounded-lg transition"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                    <span>Open Link</span>
                                  </a>
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                <div className="p-1.5 bg-white rounded-lg shadow-xs border border-border/50 shrink-0">
                                  <QRCodeSVG value={cUrl} size={56} level="M" includeMargin={false} />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <p className="text-[11px] text-muted-foreground font-mono truncate">{cUrl}</p>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {targetSharePhone && (
                                      <>
                                        <a
                                          href={whatsappShareUrl(targetSharePhone, cShareMsg)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition"
                                        >
                                          <MessageCircle className="h-3 w-3" />
                                          <span>WhatsApp</span>
                                        </a>
                                        <button
                                          type="button"
                                          disabled={sendingSms}
                                          onClick={async () => {
                                            setSendingSms(true);
                                            setSmsFeedback(null);
                                            try {
                                              await sendPaymentLinkSms({
                                                phone_number: targetSharePhone,
                                                content: `USHSPA: مرحباً، يرجى استكمال دفع قسيمة الهدايا بمبلغ ${cAmt.toFixed(3)} ${cCurr} عبر هذا الرابط: ${cUrl}`,
                                                language: 'ar',
                                              });
                                              setSmsSent(true);
                                              setSmsFeedback({ type: 'success', message: 'Payment link SMS sent successfully.' });
                                              setTimeout(() => setSmsSent(false), 3500);
                                            } catch (err) {
                                              setSmsFeedback({
                                                type: 'error',
                                                message: err instanceof Error ? err.message : 'Failed to send SMS.',
                                              });
                                            } finally {
                                              setSendingSms(false);
                                            }
                                          }}
                                          className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-50 dark:bg-sky-950/30 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-100 transition cursor-pointer disabled:opacity-60"
                                        >
                                          <MessageSquare className="h-3 w-3" />
                                          <span>{sendingSms ? 'Sending…' : smsSent ? 'SMS Sent!' : 'Send SMS'}</span>
                                        </button>
                                      </>
                                    )}
                                    {matchedCardLink && !cIsPaid && (
                                      <button
                                        type="button"
                                        onClick={() => handleSyncPaymentLink(matchedCardLink.id)}
                                        disabled={syncingLink}
                                        className="inline-flex items-center gap-1 rounded-lg border border-border/60 bg-muted/40 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer disabled:opacity-50"
                                      >
                                        <RefreshCw className={cn('h-3 w-3', syncingLink && 'animate-spin text-primary')} />
                                        <span>Check Status</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {(isPaymentRefunded || isPaymentPartiallyRefunded) && amountRefundedNum > 0 && (
                      <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/40 px-3 py-2 text-xs flex items-center justify-between text-rose-700 dark:text-rose-300">
                        <span className="font-semibold">Refunded Amount:</span>
                        <span className="font-mono font-bold">
                          {formatAmount(amountRefundedNum, latestPayment?.currency || voucher.currency)}
                        </span>
                      </div>
                    )}

                    {smsFeedback && (
                      <div
                        className={cn(
                          'flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition',
                          smsFeedback.type === 'success'
                            ? 'border border-emerald-300/60 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                            : 'border border-destructive/30 bg-destructive/10 text-destructive'
                        )}
                      >
                        {smsFeedback.type === 'success' ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
                        )}
                        <span className="flex-1">{smsFeedback.message}</span>
                        <button
                          type="button"
                          onClick={() => setSmsFeedback(null)}
                          className="text-[10px] underline ml-auto cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : (
            /* ── TAB 3: HISTORY & AUDIT LOG ── */
            <div className="space-y-4">
              {/* 1. Creation Record Card */}
              <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-primary/5 via-card to-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Creation Record
                    </h4>
                  </div>
                  <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold bg-primary/10 text-primary uppercase">
                    Initial Record
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl bg-card border border-border/40 p-2.5">
                    <p className="text-[10px] text-muted-foreground font-medium">Created Timestamp</p>
                    <p className="font-semibold text-foreground mt-0.5">
                      {formatDateTime(voucher.created_at)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-card border border-border/40 p-2.5">
                    <p className="text-[10px] text-muted-foreground font-medium">Created By</p>
                    {(() => {
                      const creator = resolveVoucherCreator(voucher, employeeMap);
                      return (
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <p className="font-semibold text-foreground truncate" title={creator.name}>
                            {creator.name}
                          </p>
                          {creator.role && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium bg-primary/10 text-primary border border-primary/20">
                              {creator.role}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  <div className="rounded-xl bg-card border border-border/40 p-2.5">
                    <p className="text-[10px] text-muted-foreground font-medium">Sales Channel</p>
                    <p className="font-semibold text-foreground mt-0.5 uppercase font-mono">
                      {voucher.payment_through || 'USHDESK'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-card border border-border/40 p-2.5">
                    <p className="text-[10px] text-muted-foreground font-medium">Initial Total</p>
                    <p className="font-bold text-primary mt-0.5 font-mono">
                      {formatAmount(voucher.total_amount, voucher.currency)}
                    </p>
                  </div>
                </div>
              </div>

              {/* 2. Updates & Audit Trail */}
              <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-primary" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Activity &amp; Updates Log
                    </h4>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {Array.isArray(voucher.update_history) ? `${voucher.update_history.length} event(s)` : 'No updates recorded'}
                  </span>
                </div>

                {Array.isArray(voucher.update_history) && voucher.update_history.length > 0 ? (
                  <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-border/60">
                    {voucher.update_history.map((entry, idx) => {
                      const action = String(entry.action || 'updated');
                      const isCreated = action === 'created' || action === 'voucher_created';
                      const isStatus = action.includes('status');
                      const timestamp = entry.timestamp || entry.created_at;
                      const actor = resolveAuditLogActor(entry, voucher, employeeMap);

                      return (
                        <div key={idx} className="relative group">
                          {/* Dot on timeline */}
                          <div className={cn(
                            'absolute -left-6 top-1.5 h-3.5 w-3.5 rounded-full border-2 border-background flex items-center justify-center',
                            isCreated ? 'bg-primary' : isStatus ? 'bg-amber-500' : 'bg-violet-500'
                          )} />

                          <div className="rounded-xl border border-border/50 bg-card p-3 space-y-1.5 shadow-xs">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-bold text-xs text-foreground capitalize">
                                {action.replace(/_/g, ' ')}
                              </span>
                              <span className="text-[11px] text-muted-foreground font-mono">
                                {formatDateTime(timestamp)}
                              </span>
                            </div>

                            <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                              <User className="h-3 w-3 text-primary shrink-0" />
                              <span>{isCreated ? 'Created by:' : 'Updated by:'} <strong className="text-foreground">{actor.name}</strong></span>
                              {actor.role && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted text-foreground border border-border/40">
                                  {actor.role}
                                </span>
                              )}
                              {entry.ip_address && (
                                <span className="text-muted-foreground/60 font-mono text-[10px]">({entry.ip_address})</span>
                              )}
                            </div>

                            {entry.note && (
                              <div className="rounded-lg bg-muted/40 p-2 text-xs italic text-foreground">
                                &ldquo;{entry.note}&rdquo;
                              </div>
                            )}

                            {entry.changes && typeof entry.changes === 'object' && Object.keys(entry.changes).length > 0 && (
                              <div className="pt-1.5 border-t border-border/40 space-y-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Changes Applied:</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                                  {Object.entries(entry.changes).map(([k, val]: [string, any]) => (
                                    <div key={k} className="rounded-md bg-muted/30 px-2 py-1 border border-border/30">
                                      <span className="font-semibold text-muted-foreground capitalize mr-1">
                                        {k.replace(/_/g, ' ')}:
                                      </span>
                                      <span className="text-foreground font-mono">
                                        {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-border/60 p-6 text-center text-xs text-muted-foreground">
                    No field modifications or status changes have been recorded since voucher creation.
                  </div>
                )}
              </div>

              {/* 3. Milestones: Redemption & Payment */}
              {(isPaid || isRedeemed) && (
                <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 space-y-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Key Milestones</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {isPaid && (
                      <div className="flex items-center gap-2.5 rounded-xl bg-card border border-emerald-500/30 p-2.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <div>
                          <p className="font-bold text-foreground">Payment Settled</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDateTime(latestPayment?.paid_at || voucher.payment_data?.data?.InvoiceTransactions?.[0]?.TransactionDate || (voucher as any).paid_at || activePaymentLink?.paid_at || voucher.created_at)}
                          </p>
                        </div>
                      </div>
                    )}
                    {isRedeemed && (
                      <div className="flex items-center gap-2.5 rounded-xl bg-card border border-violet-500/30 p-2.5">
                        <Star className="h-4 w-4 text-violet-600 shrink-0" />
                        <div>
                          <p className="font-bold text-foreground">Voucher Redeemed</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDateTime(voucher.redeemed_at)} by {redeemedByName}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap gap-3 border-t border-border/40 px-6 py-4">
          {canAdminCancelVoucher && (
            <button
              type="button"
              onClick={() => setShowCancelModal(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-sm font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition cursor-pointer active:scale-[0.98]"
            >
              <Ban className="h-4 w-4" />
              Cancel Voucher
            </button>
          )}
          <button onClick={onClose}
            type="button"
            className="flex-1 rounded-xl border border-border/60 bg-muted/40 py-2.5 text-sm font-semibold hover:bg-muted transition">
            Close
          </button>
          {activeTab === 'details' ? (
            <>
              {isRedeemed ? (
                isAdmin && (
                  <button
                    type="button"
                    onClick={() => onReschedule?.(voucher, bookingId || undefined, booking)}
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white bg-primary hover:bg-primary/90 shadow-sm transition active:scale-[0.98]"
                  >
                    <RefreshCw className="h-4 w-4" /> Reschedule
                  </button>
                )
              ) : (
                !isPending && !isVoucherCancelled && onShare && (
                  <div className="flex-1 flex justify-center">
                    <VoucherShareDropdown
                      voucher={voucher}
                      label="Share Reminder"
                      className="w-full justify-center py-2.5 text-sm"
                      dropUp={true}
                      onSelectChannel={onShare}
                      onCopyUrl={onCopyUrl}
                    />
                  </div>
                )
              )}
              {isDeliveryScheduled && (
                <button
                  type="button"
                  onClick={() => setShowRescheduleDeliveryModal(true)}
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 shadow-sm transition active:scale-[0.98] cursor-pointer"
                >
                  <Calendar className="h-4 w-4" /> Reschedule Delivery
                </button>
              )}
              {canRedeem && !hasUnpaidVoucherInvoice && (
                <button
                  type="button"
                  onClick={handleRedeemClick}
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition active:scale-[0.98] cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" /> Redeem
                </button>
              )}
            </>
          ) : (
            <>
              {!isPaid && !isPaymentRefunded && !isPaymentPartiallyRefunded && !isVoucherCancelled && (!effectivePaymentUrl || hasUnpaidVoucherInvoice) && (
                <button
                  type="button"
                  onClick={() => {
                    const firstPending = splitInvoicesList.find((inv: any) => {
                      const st = String(inv?.status || inv?.payment_status || 'pending').toLowerCase();
                      return !['paid', 'success', 'completed', 'cancelled', 'canceled', 'refunded'].includes(st);
                    });
                    if (firstPending) {
                      const isSupp = String(firstPending?.invoice_role || '').toLowerCase() === 'additional_service';
                      setSelectedPaymentTarget({
                        amount: parseFloat(String(firstPending?.amount ?? voucher.total_amount ?? 0)) || 0,
                        invoiceId: firstPending?.invoice_id ? String(firstPending.invoice_id) : null,
                        invoiceNumber: firstPending?.invoice_number ? String(firstPending.invoice_number) : null,
                        supplementaryPaymentId: isSupp && firstPending?.payment_id ? String(firstPending.payment_id) : null,
                        allowSplit: !isSupp && splitInvoicesList.length <= 1,
                      });
                    } else {
                      setSelectedPaymentTarget(null);
                    }
                    setShowMakePaymentModal(true);
                  }}
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 shadow-sm transition active:scale-[0.98] cursor-pointer"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>{hasUnpaidVoucherInvoice ? 'Pay Pending Invoice' : 'Generate Payment Link'}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Admin Cancel Gift Voucher Modal */}
      {showCancelModal && (
        <VoucherCancellationModal
          voucherId={voucher.id}
          voucherNumber={voucher.voucher_number || null}
          invoiceNumber={invoiceNumber}
          voucherStatus={voucher.status}
          isPaid={Boolean(isPaid)}
          totalAmount={parseFloat(String(voucher.total_amount ?? 0)) || 0}
          discountAmount={parseFloat(String(voucher.discount ?? 0)) || 0}
          currency={voucher.currency || 'KWD'}
          serviceName={
            voucher.service_data?.name ||
            (isDigital
              ? (voucher.digital_product_data?.title || 'Digital Gift Item')
              : (isPhysical ? 'Gift Voucher / Physical Items' : 'Gift Voucher'))
          }
          senderName={voucher.sender_data?.name || voucher.sender_details?.name || null}
          onClose={() => setShowCancelModal(false)}
          onSuccess={() => {
            setVoucher((prev) => ({ ...prev, status: 'cancelled' }));
            onRefresh?.();
          }}
        />
      )}

      {/* Invoice Details Modal */}
      {showInvoiceModal && (() => {
        const activeInvNum =
          selectedInvoicePopup?.invoiceNumber ||
          invoiceNumber ||
          `INV-${voucher.voucher_number || voucher.id.slice(0, 8)}`;
        const activeInvRecord =
          selectedInvoicePopup && selectedInvoicePopup.invoiceNumber !== invoiceNumber
            ? null
            : invoiceRecord;
        return (
          <InvoiceDetailModal
            key={activeInvNum}
            invoiceNumber={activeInvNum}
            invoiceRecord={activeInvRecord}
            bookingData={{
              customerName: voucher.sender_data?.name || voucher.sender_details?.name || voucher.recipient_data?.name || 'Customer',
              customerPhone: voucher.sender_data?.phone_number || voucher.sender_details?.phone_number,
              customerEmail: voucher.sender_data?.email || voucher.sender_details?.email,
              serviceName: voucher.service_data?.name || (isPhysical ? 'Gift Voucher / Physical Items' : 'Gift Voucher'),
              servicePrice: selectedInvoicePopup ? selectedInvoicePopup.amount : (packageOrServicePrice || voucher.service_data?.base_price || voucher.service_data?.price || voucher.total_amount),
              isPackage: isPackageVoucher,
              packageName: isPackageVoucher ? packageName : null,
              packagePrice: isPackageVoucher ? (selectedInvoicePopup ? selectedInvoicePopup.amount : packageOrServicePrice) : null,
              includedServices: isPackageVoucher ? packageIncludedServices : undefined,
              orderedItems: physicalItems,
              addons: voucher.addons,
              services: (voucher.services ?? []).map((sv) => ({
                name: sv.service_data?.name || 'Spa Service',
                price: getVoucherServicePrice(sv),
                addons: sv.addons ?? [],
                extraMinutes: Number(sv.extra_time) > 0 ? Number(sv.extra_time) : 0,
                extraPrice: sv.price_for_extra_time ? parseFloat(String(sv.price_for_extra_time)) : 0,
              })),
              extraMinutes: voucher.extra_time,
              extraPrice: voucher.price_for_extra_time ? parseFloat(voucher.price_for_extra_time) : 0,
              totalPrice: selectedInvoicePopup ? selectedInvoicePopup.amount : voucher.total_amount,
              currency: selectedInvoicePopup?.currency || voucher.currency,
              paymentMethod:
                selectedInvoicePopup?.paymentMethod ||
                latestPayment?.payment_method ||
                (voucher.payment_data?.data?.InvoiceTransactions?.[0]?.TransactionStatus ? 'Card / Online' : 'Payment Link'),
              paymentProvider:
                selectedInvoicePopup?.paymentProvider ||
                latestPayment?.payment_provider ||
                voucher.payment_provider ||
                voucher.payment_data?.data?.InvoiceTransactions?.[0]?.PaymentGateway ||
                activePaymentLink?.gateway ||
                activePaymentLink?.provider ||
                'MyFatoorah',
              paymentThrough: (voucher.payment_through && voucher.payment_through.toLowerCase() !== 'other')
                ? voucher.payment_through
                : (latestPayment?.payment_through || voucher.payment_through || 'ushdesk'),
              paymentNumber: selectedInvoicePopup ? selectedInvoicePopup.paymentNumber : paymentNumber,
              paymentDate:
                selectedInvoicePopup?.paidAt ||
                latestPayment?.paid_at ||
                voucher.payment_data?.data?.InvoiceTransactions?.[0]?.TransactionDate ||
                (voucher as any).paid_at ||
                activePaymentLink?.paid_at,
              transactionId: selectedInvoicePopup ? selectedInvoicePopup.transactionId : transactionId,
              traceId: selectedInvoicePopup ? selectedInvoicePopup.traceId : authCode,
              bookingNumber: voucher.voucher_number || `VOU-${voucher.id.slice(0, 8)}`,
              branchName: voucher.branch_data?.name,
              status: selectedInvoicePopup ? selectedInvoicePopup.status : (isPaid ? 'completed' : 'pending'),
            }}
            onClose={() => {
              setShowInvoiceModal(false);
              setSelectedInvoicePopup(null);
            }}
          />
        );
      })()}

      {/* Make Payment Modal (Step 1: Select Provider -> Step 2: Make Payment Now) */}
      {showMakePaymentModal && (
        <MakePaymentModal
          isOpen={showMakePaymentModal}
          onClose={() => {
            setShowMakePaymentModal(false);
            setSelectedPaymentTarget(null);
            if (isPending || hasUnpaidVoucherInvoice) {
              void refreshVoucher();
            }
          }}
          targetType="voucher"
          targetId={voucher.id}
          targetNumber={voucher.voucher_number}
          targetLabel="Voucher No:"
          invoiceId={selectedPaymentTarget?.invoiceId ?? null}
          invoiceNumber={selectedPaymentTarget?.invoiceNumber ?? null}
          supplementaryPaymentId={selectedPaymentTarget?.supplementaryPaymentId ?? null}
          amount={selectedPaymentTarget ? selectedPaymentTarget.amount : voucher.total_amount}
          currency={voucher.currency}
          allowSplitPayment={selectedPaymentTarget ? Boolean(selectedPaymentTarget.allowSplit) : true}
          customerName={voucher.sender_data?.name || voucher.sender_details?.name || voucher.recipient_data?.name || 'Customer'}
          customerPhone={senderPhone || recipientPhone}
          onPaymentSuccess={() => {
            void refreshVoucher();
          }}
          onSuccess={() => {
            void refreshVoucher();
            setShowMakePaymentModal(false);
            setSelectedPaymentTarget(null);
          }}
        />
      )}

      {/* Edit Voucher Modal */}
      {showEditModal && (
        <EditVoucherModal
          voucher={voucher}
          isAdmin={isAdmin}
          token={token}
          initialMode={editModalInitialMode}
          onClose={() => {
            setShowEditModal(false);
            setEditModalInitialMode('details');
          }}
          onSuccess={(updated) => {
            setVoucher(updated);
            void refreshVoucher();
            onRefresh?.();
          }}
        />
      )}

      {/* Reschedule Gift Delivery Modal */}
      {showRescheduleDeliveryModal && (
        <RescheduleDeliveryModal
          voucher={voucher}
          token={token}
          onClose={() => setShowRescheduleDeliveryModal(false)}
          onSuccess={(updated) => {
            setVoucher((prev) => ({ ...prev, ...updated }));
            onRefresh?.();
          }}
        />
      )}
    </div>
  );
}

// ── Voucher Filter Popover (Multi-Status, Channel, Created At, Activation Date & Time, Redeemed At) ──

interface VoucherFilterPopoverProps {
  statusFilters: string[];
  onStatusChange: (statuses: string[]) => void;
  channelFilter: string;
  onChannelChange: (channel: string) => void;
  createdDateFilter: DateFilterType;
  createdDateRange: DateRange;
  onCreatedDateChange: (type: DateFilterType, range: DateRange) => void;
  activatedDateFilter: DateFilterType;
  activatedDateRange: DateRange;
  onActivatedDateChange: (type: DateFilterType, range: DateRange) => void;
  redeemedDateFilter: DateFilterType;
  redeemedDateRange: DateRange;
  onRedeemedDateChange: (type: DateFilterType, range: DateRange) => void;
  onReset: () => void;
}

function VoucherFilterPopover({
  statusFilters,
  onStatusChange,
  channelFilter,
  onChannelChange,
  createdDateFilter,
  createdDateRange,
  onCreatedDateChange,
  activatedDateFilter,
  activatedDateRange,
  onActivatedDateChange,
  redeemedDateFilter,
  redeemedDateRange,
  onRedeemedDateChange,
  onReset,
}: VoucherFilterPopoverProps) {
  const [open, setOpen] = useState(false);

  const statusOptions = [
    { id: 'active', label: 'Active' },
    { id: 'scheduled', label: 'Scheduled' },
    { id: 'pending', label: 'Pending' },
    { id: 'partially_redeemed', label: 'Partially Redeemed' },
    { id: 'redeemed', label: 'Redeemed' },
    { id: 'expired', label: 'Expired' },
    { id: 'cancelled', label: 'Cancelled' },
  ];

  const channelOptions = [
    { id: 'all', label: 'All Channels' },
    { id: 'desk', label: 'Desk' },
    { id: 'ushweb', label: 'USHWeb' },
    { id: 'ushspa', label: 'USHSpa' },
  ];

  const datePresetOptions: Array<{ id: DateFilterType; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'today', label: 'Today' },
    { id: 'last_week', label: 'Last 7D' },
    { id: 'last_month', label: 'Last 30D' },
  ];

  const applyPreset = (
    type: DateFilterType,
    cb: (t: DateFilterType, r: DateRange) => void
  ) => {
    const today = kuwaitDateString();
    if (type === 'all') cb('all', {});
    else if (type === 'today') cb('today', { from: today, to: today });
    else if (type === 'last_week') cb('last_week', { from: kuwaitDatePlusDays(-7), to: today });
    else if (type === 'last_month') cb('last_month', { from: kuwaitDatePlusDays(-30), to: today });
  };

  const activeCount =
    (statusFilters.length > 0 && statusFilters.length < statusOptions.length ? 1 : 0) +
    (channelFilter !== 'all' ? 1 : 0) +
    (createdDateFilter !== 'all' ? 1 : 0) +
    (activatedDateFilter !== 'all' ? 1 : 0) +
    (redeemedDateFilter !== 'all' ? 1 : 0);

  const toggleStatus = (stId: string) => {
    if (statusFilters.includes(stId)) {
      onStatusChange(statusFilters.filter((s) => s !== stId));
    } else {
      onStatusChange([...statusFilters, stId]);
    }
  };

  const handleSelectAllStatuses = () => {
    onStatusChange(statusOptions.map((s) => s.id));
  };

  const handleClearStatuses = () => {
    onStatusChange([]);
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <div className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'flex h-10 items-center gap-2 rounded-xl border bg-card px-3.5 text-xs font-semibold shadow-xs transition hover:bg-muted/50 cursor-pointer',
          activeCount > 0 ? 'border-primary/50 text-primary bg-primary/5' : 'border-border text-foreground'
        )}
      >
        <SlidersHorizontal className="h-4 w-4" />
        <span>Filters</span>
        {activeCount > 0 && (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary text-white text-[10px] font-bold px-1">
            {activeCount}
          </span>
        )}
        <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setOpen(false)}
          />

          {/* Popup Modal Dialog */}
          <div className="relative z-10 flex w-full max-w-4xl max-h-[88vh] flex-col overflow-hidden rounded-3xl border border-border/80 bg-card shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border/50 bg-muted/30 px-6 py-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-foreground">Filter Gift Vouchers</h3>
                    {activeCount > 0 && (
                      <span className="inline-flex items-center rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                        {activeCount} active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Filter by status, sales channel, created date, activation date &amp; time, and redeemed date
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition cursor-pointer"
                aria-label="Close filter popup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* 1. Status Multi-select */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Status (Multi-Select)
                  </label>
                  <div className="flex items-center gap-2.5 text-xs">
                    <button
                      type="button"
                      onClick={handleSelectAllStatuses}
                      className="text-primary hover:underline font-semibold cursor-pointer"
                    >
                      Select all
                    </button>
                    <span className="text-border">•</span>
                    <button
                      type="button"
                      onClick={handleClearStatuses}
                      className="text-muted-foreground hover:text-foreground font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {statusOptions.map((opt) => {
                    const isChecked = statusFilters.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={cn(
                          'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer transition select-none',
                          isChecked
                            ? 'border-primary bg-primary/10 text-foreground shadow-2xs'
                            : 'border-border/70 bg-background/60 hover:bg-muted/40 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleStatus(opt.id)}
                          className="h-4 w-4 shrink-0 rounded border-border text-primary focus:ring-primary/20 cursor-pointer"
                        />
                        <span className="leading-snug">{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* 2. Sales Channel */}
              <div className="space-y-2 pt-2 border-t border-border/40">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                  Sales Channel
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {channelOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChannelChange(opt.id)}
                      className={cn(
                        'rounded-xl border py-2 px-3 text-xs font-semibold text-center transition cursor-pointer',
                        channelFilter === opt.id
                          ? 'border-primary bg-primary text-white shadow-xs'
                          : 'border-border/70 bg-background/60 hover:bg-muted/40 text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Created At, Activation Date & Time, Redeemed At Date Ranges (3-column responsive cards) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2 border-t border-border/40">
                {/* Created At Card */}
                <div className="rounded-2xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      Created At
                    </label>
                    {createdDateFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => onCreatedDateChange('all', {})}
                        className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {datePresetOptions.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id, onCreatedDateChange)}
                        className={cn(
                          'rounded-lg border py-1.5 px-1.5 text-[10px] font-semibold text-center transition cursor-pointer whitespace-nowrap',
                          createdDateFilter === p.id
                            ? 'border-primary bg-primary text-white shadow-2xs'
                            : 'border-border/70 bg-background hover:bg-muted text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 pt-1">
                    <div>
                      <span className="block text-[11px] font-semibold text-muted-foreground mb-1">From Date</span>
                      <input
                        type="date"
                        value={createdDateRange.from || ''}
                        onChange={(e) => {
                          const from = e.target.value || undefined;
                          const to = createdDateRange.to;
                          onCreatedDateChange(!from && !to ? 'all' : 'custom', { from, to });
                        }}
                        className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] font-semibold text-muted-foreground mb-1">To Date</span>
                      <input
                        type="date"
                        value={createdDateRange.to || ''}
                        onChange={(e) => {
                          const to = e.target.value || undefined;
                          const from = createdDateRange.from;
                          onCreatedDateChange(!from && !to ? 'all' : 'custom', { from, to });
                        }}
                        className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  </div>
                </div>

                {/* Activation Date & Time Card */}
                <div className="rounded-2xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                      Activation Date & Time
                    </label>
                    {activatedDateFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => onActivatedDateChange('all', {})}
                        className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {datePresetOptions.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id, onActivatedDateChange)}
                        className={cn(
                          'rounded-lg border py-1.5 px-1.5 text-[10px] font-semibold text-center transition cursor-pointer whitespace-nowrap',
                          activatedDateFilter === p.id
                            ? 'border-primary bg-primary text-white shadow-2xs'
                            : 'border-border/70 bg-background hover:bg-muted text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 pt-1">
                    <div>
                      <span className="block text-[11px] font-semibold text-muted-foreground mb-1">From Date</span>
                      <input
                        type="date"
                        value={activatedDateRange.from || ''}
                        onChange={(e) => {
                          const from = e.target.value || undefined;
                          const to = activatedDateRange.to;
                          onActivatedDateChange(!from && !to ? 'all' : 'custom', { from, to });
                        }}
                        className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] font-semibold text-muted-foreground mb-1">To Date</span>
                      <input
                        type="date"
                        value={activatedDateRange.to || ''}
                        onChange={(e) => {
                          const to = e.target.value || undefined;
                          const from = activatedDateRange.from;
                          onActivatedDateChange(!from && !to ? 'all' : 'custom', { from, to });
                        }}
                        className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  </div>
                </div>

                {/* Redeemed At Card */}
                <div className="rounded-2xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-violet-500" />
                      Redeemed At
                    </label>
                    {redeemedDateFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => onRedeemedDateChange('all', {})}
                        className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {datePresetOptions.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id, onRedeemedDateChange)}
                        className={cn(
                          'rounded-lg border py-1.5 px-1.5 text-[10px] font-semibold text-center transition cursor-pointer whitespace-nowrap',
                          redeemedDateFilter === p.id
                            ? 'border-primary bg-primary text-white shadow-2xs'
                            : 'border-border/70 bg-background hover:bg-muted text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 pt-1">
                    <div>
                      <span className="block text-[11px] font-semibold text-muted-foreground mb-1">From Date</span>
                      <input
                        type="date"
                        value={redeemedDateRange.from || ''}
                        onChange={(e) => {
                          const from = e.target.value || undefined;
                          const to = redeemedDateRange.to;
                          onRedeemedDateChange(!from && !to ? 'all' : 'custom', { from, to });
                        }}
                        className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] font-semibold text-muted-foreground mb-1">To Date</span>
                      <input
                        type="date"
                        value={redeemedDateRange.to || ''}
                        onChange={(e) => {
                          const to = e.target.value || undefined;
                          const from = redeemedDateRange.from;
                          onRedeemedDateChange(!from && !to ? 'all' : 'custom', { from, to });
                        }}
                        className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-border/50 bg-muted/20 px-6 py-4 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onReset();
                }}
                disabled={activeCount === 0}
                className="rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Reset All
              </button>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-xl bg-primary px-6 py-2 text-xs font-bold text-white shadow-sm hover:bg-primary/90 transition active:scale-[0.98] cursor-pointer"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Bulk Action Modals ────────────────────────────────────────────────────────

function BulkUpdateStatusModal({
  selectedCount,
  onClose,
  onSubmit,
}: {
  selectedCount: number;
  onClose: () => void;
  onSubmit: (status: string, note?: string) => Promise<void>;
}) {
  const [targetStatus, setTargetStatus] = useState<string>('active');
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(targetStatus, note.trim() || undefined);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border/40 pb-3">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-primary" />
            <h3 className="font-extrabold text-sm text-foreground">Update Status ({selectedCount} Vouchers)</h3>
          </div>
          <button onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-destructive">
              {error}
            </div>
          )}
          <div>
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1.5">New Status</label>
            <select
              value={targetStatus}
              onChange={(e) => setTargetStatus(e.target.value)}
              className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs font-semibold outline-none focus:border-primary"
            >
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="redeemed">Redeemed</option>
              <option value="expired">Expired</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1.5">Update Reason / Note (Optional)</label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Bulk status update approved by supervisor"
              className="w-full rounded-xl border border-border bg-background p-3 text-xs outline-none focus:border-primary resize-none"
            />
          </div>
          <div className="flex gap-2 pt-2 border-t border-border/40">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 h-9 rounded-xl border border-border bg-muted/40 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 h-9 rounded-xl bg-primary text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              <span>Apply Status</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface BulkDeleteModalProps {
  selectedVouchers: Voucher[];
  onClose: () => void;
  onConfirm: (validIds: string[]) => Promise<void>;
}

function BulkDeleteModal({
  selectedVouchers,
  onClose,
  onConfirm,
}: BulkDeleteModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPendingStatus = (status?: string | null) => {
    const s = (status || '').trim().toLowerCase();
    return s === 'pending' || s === 'created' || s === 'payment_pending';
  };

  const deletableVouchers = useMemo(
    () => selectedVouchers.filter((v) => isPendingStatus(v.status)),
    [selectedVouchers]
  );

  const protectedVouchers = useMemo(
    () => selectedVouchers.filter((v) => !isPendingStatus(v.status)),
    [selectedVouchers]
  );

  const canProceed = deletableVouchers.length > 0;

  const handleDelete = async () => {
    if (!canProceed) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(deletableVouchers.map((v) => v.id));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete vouchers');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-destructive/30 bg-card p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-destructive/15 text-destructive">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-sm text-foreground">
              Delete {selectedVouchers.length} Voucher{selectedVouchers.length > 1 ? 's' : ''}
            </h3>
            <p className="text-[11px] text-muted-foreground">Only pending vouchers can be deleted</p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {/* Protection / Status Warning */}
        {protectedVouchers.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Active &amp; Redeemed Protection</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              {protectedVouchers.length} of {selectedVouchers.length} voucher(s) have an active, redeemed, or completed status and <strong>cannot be deleted</strong>.
              {deletableVouchers.length > 0
                ? ` Only the ${deletableVouchers.length} pending voucher(s) will be deleted.`
                : ' None of the selected vouchers are pending. Deletion is not allowed.'}
            </p>
          </div>
        )}

        <p className="text-xs text-muted-foreground leading-relaxed">
          {canProceed ? (
            <>
              Are you sure you want to permanently delete the <strong className="text-foreground">{deletableVouchers.length}</strong> pending gift voucher{deletableVouchers.length > 1 ? 's' : ''}?
              All associated records will be removed.
            </>
          ) : (
            <>
              No pending vouchers selected. Only pending vouchers can be deleted. Active and redeemed gift vouchers cannot be deleted.
            </>
          )}
        </p>

        <div className="flex gap-2 pt-2 border-t border-border/40 text-xs">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 h-9 rounded-xl border border-border bg-muted/40 font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={submitting || !canProceed}
            className="flex-1 h-9 rounded-xl bg-destructive text-destructive-foreground font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            <span>Confirm Delete ({deletableVouchers.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Report Generator Definitions & Modal ───────────────────────────────────────

type ReportFormat = 'csv' | 'xlsx' | 'pdf';

interface ReportField {
  id: string;
  label: string;
  category: 'General' | 'Service' | 'Financial' | 'Parties' | 'Audit';
  defaultSelected: boolean;
}

const REPORT_FIELDS: ReportField[] = [
  // General
  { id: 'secret_code', label: 'Voucher Code', category: 'General', defaultSelected: true },
  { id: 'voucher_number', label: 'Voucher Number', category: 'General', defaultSelected: true },
  { id: 'status', label: 'Status', category: 'General', defaultSelected: true },
  { id: 'payment_through', label: 'Sales Channel', category: 'General', defaultSelected: true },
  { id: 'gift_category', label: 'Gift Category', category: 'General', defaultSelected: false },

  // Service
  { id: 'service_name', label: 'Service Name', category: 'Service', defaultSelected: true },
  { id: 'duration', label: 'Duration (Mins)', category: 'Service', defaultSelected: true },
  { id: 'branch_name', label: 'Branch', category: 'Service', defaultSelected: true },
  { id: 'arrangement_name', label: 'Arrangement / Room', category: 'Service', defaultSelected: false },
  { id: 'addons', label: 'Add-ons', category: 'Service', defaultSelected: false },

  // Financial
  { id: 'total_amount', label: 'Total Amount', category: 'Financial', defaultSelected: true },
  { id: 'discount', label: 'Discount Amount', category: 'Financial', defaultSelected: true },
  { id: 'discount_requested_by', label: 'Discount Requested By', category: 'Financial', defaultSelected: false },
  { id: 'currency', label: 'Currency', category: 'Financial', defaultSelected: true },
  { id: 'payment_provider', label: 'Payment Provider', category: 'Financial', defaultSelected: true },
  { id: 'payment_method', label: 'Payment Method', category: 'Financial', defaultSelected: true },
  { id: 'invoice_number', label: 'Invoice Number', category: 'Financial', defaultSelected: true },
  { id: 'payment_number', label: 'Transaction / Payment ID', category: 'Financial', defaultSelected: false },

  // Parties
  { id: 'sender_name', label: 'Sender Name', category: 'Parties', defaultSelected: true },
  { id: 'sender_phone', label: 'Sender Phone', category: 'Parties', defaultSelected: true },
  { id: 'recipient_name', label: 'Recipient Name', category: 'Parties', defaultSelected: true },
  { id: 'recipient_phone', label: 'Recipient Phone', category: 'Parties', defaultSelected: true },
  { id: 'gift_message', label: 'Gift Message', category: 'Parties', defaultSelected: false },

  // Audit
  { id: 'created_at', label: 'Created At', category: 'Audit', defaultSelected: true },
  { id: 'activation_datetime', label: 'Activated At', category: 'Audit', defaultSelected: false },
  { id: 'referenced_by', label: 'Referred By', category: 'Audit', defaultSelected: false },
  { id: 'expire_date', label: 'Expires At', category: 'Audit', defaultSelected: true },
  { id: 'redeemed_at', label: 'Redeemed At', category: 'Audit', defaultSelected: true },
  { id: 'redeemed_by', label: 'Redeemed By (Staff)', category: 'Audit', defaultSelected: false },
  { id: 'created_by', label: 'Created By (Staff)', category: 'Audit', defaultSelected: false },
];

function getVoucherFieldValue(
  voucher: Voucher,
  fieldId: string,
  employeeMap?: Record<string, string>
): string {
  switch (fieldId) {
    case 'secret_code':
      return voucher.secret_code || '';
    case 'voucher_number':
      return voucher.voucher_number || '';
    case 'status':
      return voucher.status || '';
    case 'payment_through':
      return voucher.payment_through || 'USHDESK';
    case 'gift_category':
      return voucher.gift_category || 'service';
    case 'service_name':
      return voucher.service_data?.name || 'Gift Voucher';
    case 'duration':
      return `${getVoucherTotalDuration(voucher)} min`;
    case 'branch_name':
      return normalizeBranchName(voucher.branch_data?.name) || voucher.branch_data?.name || '';
    case 'arrangement_name':
      return voucher.service_arrangement_data?.arrangement_name || '';
    case 'addons':
      return Array.isArray(voucher.addons)
        ? voucher.addons.map((a: any) => a.name || a.addon_name).filter(Boolean).join('; ')
        : '';
    case 'total_amount':
      return String(voucher.total_amount ?? 0);
    case 'discount':
      return String(voucher.discount ?? 0);
    case 'discount_requested_by':
      return voucher.discount_requested_by || '—';
    case 'currency':
      return voucher.currency || 'KWD';
    case 'payment_provider':
      return (
        voucher.payment_provider ||
        (voucher.payment_data as any)?.payment_provider ||
        (voucher.payment_data as any)?.gateway ||
        voucher.payment_data?.data?.InvoiceTransactions?.[0]?.PaymentGateway ||
        ''
      );
    case 'payment_method':
      return (
        voucher.payment_method ||
        (voucher.payment_data as any)?.payment_method ||
        voucher.payment_data?.data?.InvoiceTransactions?.[0]?.PaymentGateway ||
        ''
      );
    case 'invoice_number':
      return voucher.invoice_number || (voucher.payment_data as any)?.invoice_number || '';
    case 'payment_number':
      return voucher.payment_number || (voucher.payment_data as any)?.payment_number || '';
    case 'sender_name':
      return voucher.sender_data?.name || voucher.sender_details?.name || '';
    case 'sender_phone':
      return voucher.sender_data?.phone_number || voucher.sender_details?.phone_number || '';
    case 'recipient_name':
      return voucher.recipient_data?.name || voucher.recipient_details?.name || (voucher as any).gift_to || '';
    case 'recipient_phone':
      return voucher.recipient_phone || voucher.recipient_data?.phone_number || voucher.recipient_details?.phone_number || '';
    case 'gift_message':
      return voucher.gift_message || '';
    case 'created_at':
      return voucher.created_at ? fmtDate(voucher.created_at) : '';
    case 'activation_datetime':
      return voucher.activation_datetime ? fmtDate(voucher.activation_datetime) : '';
    case 'referenced_by':
      return voucher.referenced_by_name
        ? `${voucher.referenced_by_name}${voucher.referral_number ? ` (#${voucher.referral_number})` : ''}`
        : '';
    case 'expire_date':
      return voucher.expire_date ? fmtDate(voucher.expire_date) : '';
    case 'redeemed_at':
      return voucher.redeemed_at ? fmtDate(voucher.redeemed_at) : '';
    case 'redeemed_by':
      return voucher.redeemed_by ? (employeeMap?.[voucher.redeemed_by] || voucher.redeemed_by) : '';
    case 'created_by': {
      const creator = resolveVoucherCreator(voucher, employeeMap);
      return creator.role ? `${creator.name} (${creator.role})` : creator.name;
    }
    default:
      return '';
  }
}

function exportToCsv(
  selectedVouchers: Voucher[],
  selectedFields: ReportField[],
  employeeMap?: Record<string, string>
) {
  const headers = selectedFields.map((f) => f.label);
  const rows = selectedVouchers.map((v) =>
    selectedFields.map((f) => {
      const val = getVoucherFieldValue(v, f.id, employeeMap);
      return `"${val.replace(/"/g, '""')}"`;
    })
  );

  const csvContent =
    'data:text/csv;charset=utf-8,\uFEFF' +
    [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  const nowStr = new Date().toISOString().split('T')[0];
  link.setAttribute('download', `ushspa_gift_vouchers_report_${nowStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function exportToXlsx(
  selectedVouchers: Voucher[],
  selectedFields: ReportField[],
  employeeMap?: Record<string, string>
) {
  const escapeXml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const headerCells = selectedFields
    .map((f) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(f.label)}</Data></Cell>`)
    .join('');

  const rowNodes = selectedVouchers
    .map((v) => {
      const cells = selectedFields
        .map((f) => {
          const val = getVoucherFieldValue(v, f.id, employeeMap);
          const isNum = (f.id === 'total_amount' || f.id === 'discount') && !isNaN(Number(val));
          if (isNum) {
            return `<Cell ss:StyleID="Number"><Data ss:Type="Number">${val}</Data></Cell>`;
          }
          return `<Cell ss:StyleID="Data"><Data ss:Type="String">${escapeXml(val)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('\n');

  const xmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF" ss:FontName="Calibri" ss:Size="11"/>
   <Interior ss:Color="#1E293B" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0F172A"/>
   </Borders>
  </Style>
  <Style ss:ID="Data">
   <Font ss:FontName="Calibri" ss:Size="11"/>
   <Alignment ss:Vertical="Center"/>
  </Style>
  <Style ss:ID="Number">
   <Font ss:FontName="Calibri" ss:Size="11"/>
   <NumberFormat ss:Format="#,##0.000"/>
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Gift Vouchers">
  <Table>
   <Row ss:Height="24">${headerCells}</Row>
   ${rowNodes}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xmlContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  const nowStr = new Date().toISOString().split('T')[0];
  link.setAttribute('download', `ushspa_gift_vouchers_report_${nowStr}.xls`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function exportToPdf(
  selectedVouchers: Voucher[],
  selectedFields: ReportField[],
  employeeMap?: Record<string, string>
) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups to export and print PDF reports.');
    return;
  }

  const nowStr = new Date().toLocaleString();
  const totalAmount = selectedVouchers.reduce((s, v) => s + (parseFloat(v.total_amount) || 0), 0);
  const activeCount = selectedVouchers.filter((v) => v.status?.toLowerCase() === 'active').length;
  const redeemedCount = selectedVouchers.filter((v) => v.status?.toLowerCase() === 'redeemed').length;

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const headersHtml = selectedFields.map((f) => `<th>${escapeHtml(f.label)}</th>`).join('');

  const rowsHtml = selectedVouchers
    .map(
      (v, idx) => `
    <tr class="${idx % 2 === 0 ? 'even' : 'odd'}">
      ${selectedFields
        .map((f) => {
          const val = getVoucherFieldValue(v, f.id, employeeMap);
          const isNum = f.id === 'total_amount' || f.id === 'discount';
          return `<td class="${isNum ? 'num' : ''}">${escapeHtml(val)}</td>`;
        })
        .join('')}
    </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>USH Spa - Gift Vouchers Report</title>
  <style>
    @page {
      size: landscape;
      margin: 10mm;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 20px;
      color: #1e293b;
      background: #fff;
      font-size: 11px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 14px;
      margin-bottom: 16px;
    }
    .brand h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: #0f172a;
    }
    .brand p {
      margin: 2px 0 0;
      font-size: 11px;
      color: #64748b;
    }
    .meta {
      text-align: right;
      font-size: 10px;
      color: #64748b;
    }
    .kpis {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;
    }
    .kpi {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 12px;
      min-width: 110px;
    }
    .kpi-label {
      font-size: 9px;
      text-transform: uppercase;
      font-weight: 700;
      color: #64748b;
    }
    .kpi-val {
      font-size: 14px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
    }
    th {
      background-color: #0f172a;
      color: #fff;
      text-align: left;
      padding: 6px 8px;
      font-weight: 700;
      border: 1px solid #0f172a;
      white-space: nowrap;
    }
    td {
      padding: 5px 8px;
      border: 1px solid #e2e8f0;
      vertical-align: top;
    }
    tr.even {
      background-color: #ffffff;
    }
    tr.odd {
      background-color: #f8fafc;
    }
    td.num {
      text-align: right;
      font-family: monospace;
    }
    .no-print {
      margin-bottom: 16px;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 6px;
      border: 1px solid #0f172a;
      background: #0f172a;
      color: #fff;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
    }
    @media print {
      .no-print { display: none !important; }
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="header">
    <div class="brand">
      <h1>USH SPA — GIFT VOUCHERS REPORT</h1>
      <p>Luxury Wellness &amp; Day Spa Appointments &amp; Vouchers</p>
    </div>
    <div class="meta">
      <div><strong>Generated:</strong> ${nowStr}</div>
      <div><strong>Records:</strong> ${selectedVouchers.length} Vouchers</div>
    </div>
  </div>
  <div class="kpis">
    <div class="kpi">
      <div class="kpi-label">Total Selected</div>
      <div class="kpi-val">${selectedVouchers.length}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Value</div>
      <div class="kpi-val">${totalAmount.toFixed(3)} KWD</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Active</div>
      <div class="kpi-val">${activeCount}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Redeemed</div>
      <div class="kpi-val">${redeemedCount}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>${headersHtml}</tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 300);
    };
  </script>
</body>
</html>`;

  printWindow.document.write(html);
  printWindow.document.close();
}

interface VoucherReportModalProps {
  selectedVouchers: Voucher[];
  /** Number of vouchers matching the current filters (the rows are loaded only when the report is generated) */
  allFilteredCount: number;
  /** Loads every filtered voucher with the report fields, page by page */
  loadReportRows: () => Promise<Voucher[]>;
  employeeMap: Record<string, string>;
  onClose: () => void;
}

function VoucherReportModal({
  selectedVouchers,
  allFilteredCount,
  loadReportRows,
  employeeMap,
  onClose,
}: VoucherReportModalProps) {
  const [format, setFormat] = useState<ReportFormat>('xlsx');
  const [scope, setScope] = useState<'selected' | 'all'>(
    selectedVouchers.length > 0 ? 'selected' : 'all'
  );
  const [selectedFieldIds, setSelectedFieldIds] = useState<Set<string>>(() => {
    return new Set(REPORT_FIELDS.filter((f) => f.defaultSelected).map((f) => f.id));
  });
  const [generating, setGenerating] = useState(false);

  const [reportError, setReportError] = useState<string | null>(null);
  const targetCount = scope === 'selected' ? selectedVouchers.length : allFilteredCount;

  const categories: Array<ReportField['category']> = ['General', 'Service', 'Financial', 'Parties', 'Audit'];

  const handleToggleField = (id: string) => {
    setSelectedFieldIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedFieldIds(new Set(REPORT_FIELDS.map((f) => f.id)));
  };

  const handleDeselectAll = () => {
    setSelectedFieldIds(new Set());
  };

  const handleToggleCategory = (cat: ReportField['category']) => {
    const catFields = REPORT_FIELDS.filter((f) => f.category === cat);
    const allSelected = catFields.every((f) => selectedFieldIds.has(f.id));
    setSelectedFieldIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        catFields.forEach((f) => next.delete(f.id));
      } else {
        catFields.forEach((f) => next.add(f.id));
      }
      return next;
    });
  };

  const handleGenerate = async () => {
    if (selectedFieldIds.size === 0 || targetCount === 0) return;
    setGenerating(true);
    setReportError(null);

    const orderedFields = REPORT_FIELDS.filter((f) => selectedFieldIds.has(f.id));

    try {
      // Report fields are loaded now (100 rows per request); a selection is a subset of the filtered set
      const rows = await loadReportRows();
      const ids = new Set(selectedVouchers.map((v) => v.id));
      const targetVouchers = scope === 'selected' ? rows.filter((v) => ids.has(v.id)) : rows;
      if (format === 'csv') {
        exportToCsv(targetVouchers, orderedFields, employeeMap);
      } else if (format === 'xlsx') {
        exportToXlsx(targetVouchers, orderedFields, employeeMap);
      } else if (format === 'pdf') {
        exportToPdf(targetVouchers, orderedFields, employeeMap);
      }
      onClose();
    } catch (err) {
      console.error('Failed to export report:', err);
      setReportError(err instanceof Error ? err.message : 'Failed to load the report data');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl border border-border/80 bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/40 px-6 py-4.5 bg-muted/20 shrink-0">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-foreground leading-tight">
                Generate Gift Vouchers Report
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Select columns and export format ({targetCount} record{targetCount > 1 ? 's' : ''})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="grid h-8 w-8 place-items-center rounded-xl bg-muted/60 hover:bg-muted transition text-muted-foreground hover:text-foreground cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* 1. Scope selection (if some selected) */}
          {selectedVouchers.length > 0 && selectedVouchers.length < allFilteredCount && (
            <div className="rounded-2xl border border-border/60 bg-muted/20 p-3 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Records To Include:
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setScope('selected')}
                  className={cn(
                    'flex items-center justify-between p-2.5 rounded-xl border font-semibold transition cursor-pointer',
                    scope === 'selected'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span>Selected Vouchers</span>
                  <span className="font-mono font-bold text-foreground">{selectedVouchers.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={cn(
                    'flex items-center justify-between p-2.5 rounded-xl border font-semibold transition cursor-pointer',
                    scope === 'all'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span>All Filtered Vouchers</span>
                  <span className="font-mono font-bold text-foreground">{allFilteredCount}</span>
                </button>
              </div>
            </div>
          )}

          {/* 2. Format Selection */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
              1. Choose Report Format
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* XLSX */}
              <button
                type="button"
                onClick={() => setFormat('xlsx')}
                className={cn(
                  'flex flex-col items-start p-3.5 rounded-2xl border text-left transition cursor-pointer',
                  format === 'xlsx'
                    ? 'border-emerald-500/80 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                    : 'border-border bg-card hover:bg-muted/40'
                )}
              >
                <div className="flex items-center justify-between w-full mb-1.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <FileSpreadsheet className="h-4 w-4" />
                  </div>
                  {format === 'xlsx' && (
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  )}
                </div>
                <span className="font-bold text-xs text-foreground">Excel Workbook</span>
                <span className="text-[10px] text-muted-foreground mt-0.5">
                  Formatted spreadsheet (.xlsx / .xls)
                </span>
              </button>

              {/* CSV */}
              <button
                type="button"
                onClick={() => setFormat('csv')}
                className={cn(
                  'flex flex-col items-start p-3.5 rounded-2xl border text-left transition cursor-pointer',
                  format === 'csv'
                    ? 'border-blue-500/80 bg-blue-500/10 ring-1 ring-blue-500/30'
                    : 'border-border bg-card hover:bg-muted/40'
                )}
              >
                <div className="flex items-center justify-between w-full mb-1.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
                    <FileText className="h-4 w-4" />
                  </div>
                  {format === 'csv' && (
                    <span className="h-2 w-2 rounded-full bg-blue-500" />
                  )}
                </div>
                <span className="font-bold text-xs text-foreground">CSV Table</span>
                <span className="text-[10px] text-muted-foreground mt-0.5">
                  UTF-8 comma-separated (.csv)
                </span>
              </button>

              {/* PDF */}
              <button
                type="button"
                onClick={() => setFormat('pdf')}
                className={cn(
                  'flex flex-col items-start p-3.5 rounded-2xl border text-left transition cursor-pointer',
                  format === 'pdf'
                    ? 'border-violet-500/80 bg-violet-500/10 ring-1 ring-violet-500/30'
                    : 'border-border bg-card hover:bg-muted/40'
                )}
              >
                <div className="flex items-center justify-between w-full mb-1.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
                    <Printer className="h-4 w-4" />
                  </div>
                  {format === 'pdf' && (
                    <span className="h-2 w-2 rounded-full bg-violet-500" />
                  )}
                </div>
                <span className="font-bold text-xs text-foreground">Printable PDF</span>
                <span className="text-[10px] text-muted-foreground mt-0.5">
                  Landscape layout with spa branding
                </span>
              </button>
            </div>
          </div>

          {/* 3. Field Selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  2. Select Report Fields
                </label>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  <strong className="text-foreground">{selectedFieldIds.size}</strong> of {REPORT_FIELDS.length} fields selected
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <span className="text-muted-foreground/40">•</span>
                <button
                  type="button"
                  onClick={handleDeselectAll}
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Deselect All
                </button>
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const catFields = REPORT_FIELDS.filter((f) => f.category === cat);
                const count = catFields.filter((f) => selectedFieldIds.has(f.id)).length;
                const isAll = count === catFields.length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleToggleCategory(cat)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold border transition cursor-pointer',
                      isAll
                        ? 'bg-primary/10 border-primary/40 text-primary'
                        : count > 0
                        ? 'bg-muted border-border text-foreground'
                        : 'bg-background border-border/60 text-muted-foreground hover:bg-muted/40'
                    )}
                  >
                    <span>{cat}</span>
                    <span className="text-[10px] px-1 rounded-md bg-background/80 font-mono font-bold">
                      {count}/{catFields.length}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Checkbox Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto p-1 border border-border/50 rounded-2xl bg-muted/10">
              {REPORT_FIELDS.map((field) => {
                const isChecked = selectedFieldIds.has(field.id);
                return (
                  <label
                    key={field.id}
                    className={cn(
                      'flex items-center gap-2.5 p-2 rounded-xl border text-xs cursor-pointer select-none transition',
                      isChecked
                        ? 'border-primary/30 bg-card text-foreground font-semibold shadow-xs'
                        : 'border-transparent bg-transparent text-muted-foreground hover:bg-muted/40'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleField(field.id)}
                      className="h-4 w-4 rounded text-primary focus:ring-primary/20 cursor-pointer"
                    />
                    <span className="min-w-0 flex-1 truncate">{field.label}</span>
                    <span className="text-[9px] uppercase tracking-wider text-muted-foreground/60 px-1 py-0.5 rounded bg-muted">
                      {field.category}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border/40 px-6 py-4 bg-muted/20 shrink-0">
          {reportError && <p className="text-xs font-semibold text-destructive">{reportError}</p>}
          <p className="text-xs text-muted-foreground">
            Target: <strong className="text-foreground">{targetCount}</strong> vouchers •{' '}
            <strong className="text-foreground">{selectedFieldIds.size}</strong> columns
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={generating}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || selectedFieldIds.size === 0 || targetCount === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-primary/90 transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Preparing...</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>Download {format.toUpperCase()}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Payment Through Config ─────────────────────────────────────────────────────

function getPaymentThroughConfig(ptRaw?: string | null) {
  if (!ptRaw) return null;
  const pt = ptRaw.trim().toLowerCase();
  if (pt === 'ushweb' || pt === 'web') {
    return {
      label: 'USHWeb',
      badgeClass: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800',
      dotClass: 'bg-purple-500',
    };
  }
  if (pt === 'desk' || pt === 'ushdesk') {
    return {
      label: 'Desk',
      badgeClass: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800',
      dotClass: 'bg-blue-500',
    };
  }
  if (pt === 'ushspa' || pt === 'spa' || pt === 'app') {
    return {
      label: 'USHSpa',
      badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      dotClass: 'bg-emerald-500',
    };
  }
  return {
    label: ptRaw,
    badgeClass: 'bg-muted text-muted-foreground border-border',
    dotClass: 'bg-muted-foreground',
  };
}

// ── Share Voucher Modal ────────────────────────────────────────────────────────

interface ShareVoucherModalProps {
  voucher: Voucher;
  channel?: 'sms' | 'whatsapp';
  onClose: () => void;
  onSend: (message: string, recipientName: string, channel: 'sms' | 'whatsapp') => Promise<void> | void;
}

function ShareVoucherModal({ voucher, channel = 'whatsapp', onClose, onSend }: ShareVoucherModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const recipientName =
    voucher.recipient_data?.name ||
    voucher.recipient_details?.name ||
    (voucher as any).gift_to ||
    (voucher as any).recipient_name ||
    'Valued Guest';
  const recipientPhone =
    voucher.recipient_phone ||
    voucher.recipient_data?.phone_number ||
    voucher.recipient_details?.phone_number ||
    '';
  const voucherCode = voucher.secret_code || voucher.voucher_number || voucher.id.slice(0, 8);
  const serviceName = voucher.service_data?.name || 'Spa Service';
  const expiryDate = fmtDate(voucher.expire_date);

  const [message, setMessage] = useState(() => buildVoucherShareMessage(voucher));
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleSend = async () => {
    setSending(true);
    setSendError(null);
    try {
      await onSend(message, recipientName, channel);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send reminder message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal Dialog */}
      <div className="relative z-10 w-full max-w-lg flex flex-col rounded-3xl border border-border/80 bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-border/40 px-6 py-4.5 bg-muted/20">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'grid h-10 w-10 place-items-center rounded-2xl',
                channel === 'whatsapp'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              )}
            >
              {channel === 'whatsapp' ? <MessageCircle className="h-5 w-5" /> : <MessageSquare className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-foreground leading-tight">
                  Share Reminder via {channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}
                </h3>
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                    channel === 'whatsapp'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400'
                  )}
                >
                  {channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {channel === 'whatsapp'
                  ? 'Preview template and send reminder message via WhatsApp'
                  : 'Preview template and send reminder text message via SMS'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="grid h-8 w-8 place-items-center rounded-xl bg-muted/60 hover:bg-muted transition text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Recipient & Voucher Info Card */}
          <div className="rounded-2xl border border-border/60 bg-muted/30 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs">
                <User className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="font-semibold text-foreground">{recipientName}</span>
                {recipientPhone && (
                  <span className="text-muted-foreground flex items-center gap-1 font-mono text-[11px]">
                    (<Phone className="h-2.5 w-2.5" />{recipientPhone})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold bg-primary/10 text-primary font-mono">
                  <KeyRound className="h-2.5 w-2.5" /> {voucherCode}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/30">
              <span className="truncate">{serviceName}</span>
              {expiryDate && expiryDate !== '—' && (
                <span className="shrink-0 flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Valid until: {expiryDate}
                </span>
              )}
            </div>
          </div>

          {/* Textbox Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="reminder-message" className="text-xs font-bold text-foreground">
                Formatted Reminder Message
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMessage(buildVoucherShareMessage(voucher))}
                  className="text-[11px] text-muted-foreground hover:text-foreground transition flex items-center gap-1"
                  title="Reset to default formatted message"
                >
                  <RefreshCw className="h-3 w-3" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="text-[11px] text-primary hover:text-primary/80 font-semibold transition flex items-center gap-1"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <textarea
              id="reminder-message"
              rows={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-2xl border border-border/80 bg-background p-3.5 text-xs text-foreground font-mono leading-relaxed focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition resize-y"
              placeholder="Enter reminder message..."
            />

            <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
              <span>Characters: {message.length}</span>
              <span>Recipient: {recipientPhone || 'No phone number'}</span>
            </div>

            {sendError && (
              <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{sendError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-border/40 px-6 py-4 bg-muted/10">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border/80 bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted transition shadow-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={sending || !message.trim()}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-md transition active:scale-[0.98] disabled:opacity-50',
              channel === 'whatsapp'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-blue-600 hover:bg-blue-700'
            )}
          >
            {sending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                {channel === 'whatsapp' ? <MessageCircle className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                Send via {channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function GiftVouchersPage() {
  const token = useAppSelector((s) => s.auth.token);
  const user = useAppSelector((s) => s.auth.user);
  const {
    isAdmin,
    isSpaDirector,
    isFinanceManager,
    isRefundsAndFinancePermitted,
    roleInfo,
    canDeleteGiftVoucher,
    canUpdateVoucherStatus,
    canGenerateVoucherReport,
  } = usePermissions();

  const canViewVoucherNumber = useMemo(() => {
    if (isAdmin || isSpaDirector || isFinanceManager || isRefundsAndFinancePermitted) {
      return true;
    }
    const candidates = extractRoleCandidates(roleInfo, user);
    return candidates.some((c) =>
      c.includes('admin') ||
      c.includes('administrator') ||
      c.includes('finance') ||
      c.includes('spa director') ||
      c.includes('director')
    );
  }, [isAdmin, isSpaDirector, isFinanceManager, isRefundsAndFinancePermitted, roleInfo, user]);

  const [vouchers,        setVouchers]        = useState<Voucher[]>([]);
  const [loading,         setLoading]         = useState(false);
  const [error,           setError]           = useState<string | null>(null);
  const [selectedVoucher, setSelectedVoucher] = useState<Voucher | null>(null);
  const [statusFilters,   setStatusFilters]   = useState<string[]>([]);
  const [channelFilter,   setChannelFilter]   = useState<string>('all');
  const [createdByFilter, setCreatedByFilter] = useState<string>('all');
  const [showCreate,      setShowCreate]      = useState(false);

  // Multi-select and bulk actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkStatusModal, setShowBulkStatusModal] = useState(false);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [employeeMap, setEmployeeMap] = useState<Record<string, string>>({});

  // Sales report (daily / weekly / monthly / custom)
  const [salesMenuOpen, setSalesMenuOpen] = useState(false);
  const [salesPeriod, setSalesPeriod] = useState<VoucherSalesPeriod | null>(null);
  const [assignedBranch, setAssignedBranch] = useState<{ id: string | null; name: string | null }>(() => ({
    id: getAssignedBranchId(),
    name: getAssignedBranchName(),
  }));
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authedFetch('/api/v1/employees/me');
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        const emp = (json?.data ?? json?.employee ?? json) as Record<string, any>;
        if (active && emp) {
          const bId = emp.branch_id ?? emp.branch?.id ?? emp.branch?.branch_id ?? (Array.isArray(emp.branches) && emp.branches[0]?.id ? emp.branches[0].id : null);
          const bName = emp.branch_name ?? emp.branch?.name ?? emp.branch?.branch_name ?? (Array.isArray(emp.branches) && emp.branches[0]?.name ? emp.branches[0].name : null);
          if (bId || bName) {
            setAssignedBranch({
              id: bId ? String(bId).trim() : null,
              name: bName ? String(bName).trim() : null,
            });
          }
        }
      } catch {
        // ignore
      }
    })();
    return () => { active = false; };
  }, []);
  const reportBranchId = assignedBranch.id || (user?.branch_id ? String(user.branch_id).trim() : null);
  const reportBranchName = assignedBranch.name || (user?.branch_name ? String(user.branch_name).trim() : null);

  useEffect(() => {
    authedFetch('/uauth/api/v1/employees/')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.data ?? data?.results ?? [];
        const map: Record<string, string> = {};
        list.forEach((emp: any) => {
          const name = emp.full_name || emp.name || `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || emp.user?.first_name || emp.username;
          if (emp.id && name) map[String(emp.id)] = name;
          if (emp.user_id && name) map[String(emp.user_id)] = name;
          if (emp.user?.id && name) map[String(emp.user.id)] = name;
        });
        setEmployeeMap(map);
      })
      .catch(() => {});
  }, []);

  // Creators come from the server (distinct created_by), not from a full voucher download
  const [creatorList, setCreatorList] = useState<VoucherCreator[]>([]);
  useEffect(() => {
    fetchVoucherCreators().then(setCreatorList).catch(() => undefined);
  }, []);
  const creatorOptions = useMemo(
    () =>
      creatorList
        .filter((c) => c.id && !['online', 'web', 'customer'].includes(c.id))
        .map((c) => ({
          id: c.id,
          name:
            employeeMap[c.id] ||
            (user?.id === c.id && user?.name ? user.name : c.name) ||
            (c.id.length > 20 ? `Staff (${c.id.slice(0, 6)})` : c.id),
        })),
    [creatorList, employeeMap, user]
  );

  // Date filters (Created At, Activation Date & Time, Redeemed At) & pagination
  const [dateFilter, setDateFilter] = useState<DateFilterType>('all');
  const [dateRange,  setDateRange]  = useState<DateRange>({});
  const [activatedDateFilter, setActivatedDateFilter] = useState<DateFilterType>('all');
  const [activatedDateRange,  setActivatedDateRange]  = useState<DateRange>({});
  const [redeemedDateFilter, setRedeemedDateFilter] = useState<DateFilterType>('all');
  const [redeemedDateRange,  setRedeemedDateRange]  = useState<DateRange>({});
  const [page,       setPage]       = useState(1);
  const [pageSize,   setPageSize]   = useState(20);

  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
  }, [searchQuery, statusFilters, channelFilter, createdByFilter, dateFilter, dateRange, activatedDateFilter, activatedDateRange, redeemedDateFilter, redeemedDateRange]);
  const [shareVoucher,     setShareVoucher]     = useState<Voucher | null>(null);
  const [shareChannel,     setShareChannel]     = useState<'sms' | 'whatsapp'>('whatsapp');
  const [rescheduleBookingId, setRescheduleBookingId] = useState<string | null>(null);
  const [rescheduleInitialBooking, setRescheduleInitialBooking] = useState<any>(null);
  const [successAlert,    setSuccessAlert]    = useState<{
    recipientName: string;
    voucherCode: string;
    channel?: 'sms' | 'whatsapp';
  } | null>(null);
  const [copyAlert,       setCopyAlert]       = useState<{
    voucherCode: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    if (!successAlert) return;
    const timer = setTimeout(() => {
      setSuccessAlert(null);
    }, 4500);
    return () => clearTimeout(timer);
  }, [successAlert]);

  useEffect(() => {
    if (!copyAlert) return;
    const timer = setTimeout(() => {
      setCopyAlert(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [copyAlert]);

  const handleCopyPublicUrl = useCallback((voucher: Voucher) => {
    const code = voucher.secret_code || voucher.voucher_number || voucher.id.slice(0, 8);
    const text = buildVoucherShareMessage(voucher);
    navigator.clipboard?.writeText(text);
    setCopyAlert({ voucherCode: code, url: text });
  }, []);

  const handleSendReminder = useCallback(async (msg: string, recipientName: string, channel: 'sms' | 'whatsapp') => {
    const code = shareVoucher?.secret_code || shareVoucher?.voucher_number || shareVoucher?.id.slice(0, 8) || 'Voucher';
    const phone =
      shareVoucher?.recipient_phone ||
      shareVoucher?.recipient_data?.phone_number ||
      shareVoucher?.recipient_details?.phone_number ||
      '';

    if (channel === 'whatsapp') {
      if (!phone.trim()) {
        throw new Error('Recipient phone number is missing.');
      }
      const senderName =
        shareVoucher?.gift_from ||
        shareVoucher?.sender_data?.name ||
        shareVoucher?.sender_details?.name ||
        'USH Spa';
      const publicToken = shareVoucher?.public_token || '';
      const giftCardUrl = publicToken
        ? `${(process.env.USHWEB || 'https://ushwellness.com').replace(/\/+$/, '')}/gift/${publicToken}`
        : '';

      const res = await authedFetch('/api/v1/whatsapp/voucher-reminder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          phone_number: phone.trim(),
          recipient_name: recipientName || 'Valued Guest',
          sender_name: senderName,
          gift_message: shareVoucher?.gift_message || '',
          secret_code: shareVoucher?.secret_code || code,
          public_token: publicToken,
          gift_card_url: giftCardUrl,
          message: msg,
          voucher_id: shareVoucher?.id || null,
          voucher_number: shareVoucher?.voucher_number || null,
          use_template: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.detail || data?.message || `Failed to send WhatsApp message (${res.status})`);
      }
    } else if (channel === 'sms') {
      const smsUri = smsShareUrl(phone, msg);
      window.location.href = smsUri;
    }

    setShareVoucher(null);
    setSuccessAlert({
      recipientName,
      voucherCode: code,
      channel,
    });
  }, [shareVoucher, token]);

  const handleOpenReschedule = useCallback((voucher: Voucher, bookingId?: string, bookingData?: any) => {
    const bId = bookingId || voucher.redeemed_booking_id || voucher.booking_id || voucher.booking_data?.id;
    if (bId) {
      setSelectedVoucher(null);
      setRescheduleBookingId(bId);
      setRescheduleInitialBooking(bookingData || voucher.booking_data || null);
    } else {
      setSelectedVoucher(voucher);
    }
  }, []);

  const [redeemVoucher, setRedeemVoucher] = useState<Voucher | null>(null);
  const [initialRedeemAvailabilitiesPromise, setInitialRedeemAvailabilitiesPromise] = useState<Promise<any> | null>(null);

  const handleOpenRedeem = useCallback((voucher: Voucher, promise?: Promise<any>) => {
    setSelectedVoucher(null);
    setRedeemVoucher(voucher);
    setInitialRedeemAvailabilitiesPromise(promise || null);
  }, []);

  // ── Server-driven list: filters / search / paging run in the database ─────────
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const listFilters = useMemo<VoucherListFilters>(
    () => ({
      statuses: statusFilters,
      channel: channelFilter,
      createdBy: createdByFilter,
      q: debouncedSearch,
      createdFrom: dateRange.from,
      createdTo: dateRange.to,
      activatedFrom: activatedDateRange.from,
      activatedTo: activatedDateRange.to,
      redeemedFrom: redeemedDateRange.from,
      redeemedTo: redeemedDateRange.to,
    }),
    [statusFilters, channelFilter, createdByFilter, debouncedSearch, dateRange, activatedDateRange, redeemedDateRange]
  );
  const filtersKey = JSON.stringify(listFilters);

  const [totalCount, setTotalCount] = useState(0);
  const [serverStats, setServerStats] = useState<VoucherStats | null>(null);
  const seenRows = React.useRef<Map<string, Voucher>>(new Map());
  const requestSeq = React.useRef(0);

  const loadPage = useCallback(
    async (refresh = false) => {
      const seq = ++requestSeq.current;
      setLoading(true);
      setError(null);
      try {
        const res = await fetchVoucherPage<Voucher>(listFilters, page, pageSize, { refresh });
        if (seq !== requestSeq.current) return; // a newer request superseded this one
        res.items.forEach((v) => seenRows.current.set(v.id, v));
        setVouchers(res.items);
        setTotalCount(res.total);
        // Quietly warm the next two pages so "Next" is instant
        prefetchVoucherPages(listFilters, [page + 1, page + 2], pageSize, res.totalPages);
      } catch (err) {
        if (seq === requestSeq.current) setError(err instanceof Error ? err.message : 'Failed to load vouchers');
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [listFilters, page, pageSize]
  );

  const prevFiltersKey = React.useRef(filtersKey);
  useEffect(() => {
    // A filter change also resets the page to 1 (effect above): wait for that instead of loading a stale page
    if (prevFiltersKey.current !== filtersKey) {
      prevFiltersKey.current = filtersKey;
      if (page !== 1) return;
    }
    void loadPage();
  }, [loadPage, filtersKey, page]);

  useEffect(() => {
    let active = true;
    fetchVoucherStats(listFilters)
      .then((st) => active && setServerStats(st))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [listFilters]);

  /** Reload after any change (drops the client + Next.js caches first). */
  const fetchVouchers = useCallback(async () => {
    invalidateVoucherCaches();
    await Promise.all([
      loadPage(true),
      fetchVoucherStats(listFilters, true).then(setServerStats).catch(() => undefined),
    ]);
    fetchVoucherCreators().then(setCreatorList).catch(() => undefined);
  }, [loadPage, listFilters]);

  // Keep pending vouchers in sync with external payment-link webhooks (MyFatoorah/Deema):
  // silently refresh the visible page every 5s while any visible row (or opened voucher) is pending,
  // and immediately whenever the browser tab regains focus.
  const isPendingVoucherStatus = useCallback((status?: string | null) => {
    const s = String(status || '').toLowerCase().trim();
    return s === 'pending' || s === 'created' || s === 'payment_pending' || s.includes('pending');
  }, []);

  const hasPendingVisible = useMemo(
    () =>
      vouchers.some((v) => isPendingVoucherStatus(v.status)) ||
      Boolean(selectedVoucher && isPendingVoucherStatus(selectedVoucher.status)),
    [vouchers, selectedVoucher, isPendingVoucherStatus]
  );

  const silentRefreshPending = useCallback(async () => {
    try {
      const res = await fetchVoucherPage<Voucher>(listFilters, page, pageSize, { refresh: true });
      res.items.forEach((v) => seenRows.current.set(v.id, v));
      setVouchers(res.items);
      setTotalCount(res.total);
      void fetchVoucherStats(listFilters, true).then(setServerStats).catch(() => undefined);
      if (selectedVoucher && isPendingVoucherStatus(selectedVoucher.status)) {
        const fresh = await fetchVoucherFull<Voucher>(selectedVoucher.id, true).catch(() => null);
        if (fresh && String(fresh.status || '').toLowerCase() !== String(selectedVoucher.status || '').toLowerCase()) {
          setSelectedVoucher(fresh);
        }
      }
    } catch {
      // non-blocking background refresh
    }
  }, [listFilters, page, pageSize, selectedVoucher, isPendingVoucherStatus]);

  useEffect(() => {
    if (!hasPendingVisible) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void silentRefreshPending();
      }
    };
    const onFocus = () => {
      void silentRefreshPending();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void silentRefreshPending();
      }
    }, 5000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, [hasPendingVisible, silentRefreshPending]);

  // Opening a voucher loads its full details (all JSON fields) from the database, then caches them
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const handleOpenVoucher = useCallback(async (v: Voucher) => {
    const isPendingRow = String(v.status || '').toLowerCase().includes('pending');
    const hit = isPendingRow ? undefined : peekVoucherFull<Voucher>(v.id);
    if (hit) {
      setSelectedVoucher(hit);
      return;
    }
    setOpeningId(v.id);
    setOpenError(null);
    try {
      const fresh = await fetchVoucherFull<Voucher>(v.id, isPendingRow);
      setSelectedVoucher(fresh);
      // If a pending voucher was settled externally (e.g. payment link webhook), refresh the list cache too.
      if (isPendingRow && fresh && String(fresh.status || '').toLowerCase() !== String(v.status || '').toLowerCase()) {
        invalidateVoucherCaches();
        void loadPage(true);
      }
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Failed to load voucher details');
    } finally {
      setOpeningId(null);
    }
  }, [loadPage]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilters.length > 0 || channelFilter !== 'all' ||
      dateFilter !== 'all' || activatedDateFilter !== 'all' || redeemedDateFilter !== 'all'
  );

  const paginatedVouchers = vouchers;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));


  // Bulk action helpers
  const handleBulkDelete = async (idsToDelete?: string[]) => {
    const ids = idsToDelete && idsToDelete.length > 0 ? idsToDelete : Array.from(selectedIds);
    if (ids.length === 0) return;
    const res = await authedFetch('/booknpay/api/v1/vouchers/batch-delete/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voucher_ids: ids }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || err.message || `Failed to delete vouchers (HTTP ${res.status})`);
    }
    const data = await res.json().catch(() => ({}));
    if (data.errors && data.errors.length > 0 && (!data.deleted_ids || data.deleted_ids.length === 0)) {
      throw new Error(data.errors[0]?.error || 'Failed to delete selected vouchers');
    }
    setSelectedIds(new Set());
    fetchVouchers();
  };

  const handleBulkUpdateStatus = async (status: string, note?: string) => {
    const ids = Array.from(selectedIds);
    const actorRole = roleInfo?.role_name || user?.role_name || user?.role || user?.user_type || 'Staff';
    const actorName = user?.name || 'Staff';
    const res = await authedFetch('/booknpay/api/v1/vouchers/batch-update-status/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': user?.id ? String(user.id) : '',
        'X-User-Name': encodeURIComponent(actorName),
        'X-User-Role': encodeURIComponent(actorRole),
      },
      body: JSON.stringify({
        voucher_ids: ids,
        status,
        note,
        changed_by: user?.id ? String(user.id) : undefined,
        changed_by_name: actorName,
        changed_by_role: actorRole,
        change_by_user_data: user ? {
          id: String(user.id),
          name: user.name,
          role: actorRole,
        } : undefined,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || err.message || `Failed to update status (HTTP ${res.status})`);
    }
    setSelectedIds(new Set());
    fetchVouchers();
  };

  const handleExportSelectedReport = () => {
    const selectedVouchers = selectedVoucherRows;
    if (selectedVouchers.length === 0) return;

    const headers = [
      'Voucher Code',
      'Voucher Number',
      'Status',
      'Channel',
      'Amount',
      'Currency',
      'Service',
      'Sender Name',
      'Sender Phone',
      'Recipient Name',
      'Recipient Phone',
      'Created At',
      'Expires At',
      'Redeemed At',
    ];

    const rows = selectedVouchers.map((v) => [
      `"${(v.secret_code || '').replace(/"/g, '""')}"`,
      `"${(v.voucher_number || '').replace(/"/g, '""')}"`,
      `"${(v.status || '').replace(/"/g, '""')}"`,
      `"${(v.payment_through || 'USHDESK').replace(/"/g, '""')}"`,
      `"${v.total_amount || 0}"`,
      `"${v.currency || 'KWD'}"`,
      `"${(v.service_data?.name || 'Gift Voucher').replace(/"/g, '""')}"`,
      `"${(v.sender_data?.name || v.sender_details?.name || '').replace(/"/g, '""')}"`,
      `"${(v.sender_data?.phone_number || v.sender_details?.phone_number || '').replace(/"/g, '""')}"`,
      `"${(v.recipient_data?.name || v.recipient_details?.name || '').replace(/"/g, '""')}"`,
      `"${(v.recipient_phone || v.recipient_data?.phone_number || v.recipient_details?.phone_number || '').replace(/"/g, '""')}"`,
      `"${v.created_at || ''}"`,
      `"${v.expire_date || ''}"`,
      `"${v.redeemed_at || ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const nowStr = new Date().toISOString().split('T')[0];
    link.setAttribute('download', `gift_vouchers_report_${nowStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const pageIds = useMemo(() => paginatedVouchers.map((v) => v.id), [paginatedVouchers]);
  const isAllPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const isSomePageSelected = pageIds.some((id) => selectedIds.has(id)) && !isAllPageSelected;

  const handleToggleSelectAllPage = () => {
    if (isAllPageSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        pageIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        pageIds.forEach((id) => next.add(id));
        return next;
      });
    }
  };

  const handleToggleSelect = (id: string, e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // "Select all N": every voucher matching the filters, fetched page by page (100 per request)
  const [selectingAll, setSelectingAll] = useState(false);
  const handleSelectAllFiltered = async () => {
    setSelectingAll(true);
    try {
      const rows = await fetchAllVoucherRows<Voucher>(listFilters);
      rows.forEach((v) => seenRows.current.set(v.id, v));
      setSelectedIds(new Set(rows.map((v) => v.id)));
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Failed to select vouchers');
    } finally {
      setSelectingAll(false);
    }
  };

  // Rows of the selection (all of them were loaded when they were selected)
  const selectedVoucherRows = useMemo(
    () => Array.from(selectedIds).map((id) => seenRows.current.get(id)).filter((v): v is Voucher => Boolean(v)),
    [selectedIds]
  );

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  // Aggregate stats across ALL matching vouchers (computed by the server, not just the current page)
  const stats = useMemo(
    () => ({
      total:          serverStats?.total ?? totalCount,
      active:         serverStats?.active ?? 0,
      redeemed:       serverStats?.redeemed ?? 0,
      expired:        serverStats?.expired ?? 0,
      revenue:        serverStats?.revenue ?? 0,
      pendingRevenue: serverStats?.pending_revenue ?? 0,
      amountTotal:    serverStats?.amount_total ?? 0,
      currency:       serverStats?.currency ?? vouchers[0]?.currency ?? 'KWD',
    }),
    [serverStats, totalCount, vouchers]
  );

  return (
    <DashboardShell>
      {/* ── Page header ── */}
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <Gift className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Gift Vouchers</h1>
            <p className="text-sm text-muted-foreground">Manage and track all issued gift vouchers</p>
          </div>
        </div>
      </div>

      {/* ── Success Alert Banner ── */}
      {successAlert && (
        <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4.5 py-3.5 text-xs text-emerald-800 dark:text-emerald-200 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-3 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-medium">
              Reminder message for voucher <strong className="font-mono font-bold text-emerald-950 dark:text-emerald-100">{successAlert.voucherCode}</strong> has been sent successfully{successAlert.channel ? ` via ${successAlert.channel === 'sms' ? 'SMS' : 'WhatsApp'}` : ''} to <strong className="font-bold text-emerald-950 dark:text-emerald-100">{successAlert.recipientName}</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessAlert(null)}
            className="p-1 rounded-lg hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 transition"
            aria-label="Dismiss alert banner"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ── Stat cards ── */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Total Vouchers',  value: stats.total,                                      sub: (dateFilter !== 'all' || activatedDateFilter !== 'all' || redeemedDateFilter !== 'all' || statusFilters.length > 0 || channelFilter !== 'all' || searchQuery.trim()) ? `${stats.total} filtered` : 'all time', grad: 'from-primary to-accent',         bg: 'bg-primary/5 dark:bg-primary/10',       border: 'border-primary/20' },
          { label: 'Active',          value: stats.active,                                     sub: 'ready to redeem',        grad: 'from-emerald-500 to-teal-500',    bg: 'bg-emerald-50 dark:bg-emerald-950/30',  border: 'border-emerald-200/80 dark:border-emerald-800/40' },
          { label: 'Redeemed',        value: stats.redeemed,                                   sub: 'used vouchers',          grad: 'from-blue-500 to-sky-500',        bg: 'bg-blue-50 dark:bg-blue-950/30',        border: 'border-blue-200/80 dark:border-blue-800/40' },
          { label: 'Total Revenue',   value: `${stats.revenue.toFixed(3)} ${stats.currency}`,         sub: 'active, scheduled & redeemed', grad: 'from-amber-500 to-orange-500',    bg: 'bg-amber-50 dark:bg-amber-950/30',      border: 'border-amber-200/80 dark:border-amber-800/40' },
          { label: 'Pending Revenue', value: `${stats.pendingRevenue.toFixed(3)} ${stats.currency}`, sub: 'awaiting confirmation', grad: 'from-violet-500 to-purple-500',   bg: 'bg-violet-50 dark:bg-violet-950/30',    border: 'border-violet-200/80 dark:border-violet-800/40' },
        ].map(k => (
          <div key={k.label} className={cn('relative overflow-hidden rounded-2xl border p-4 shadow-sm transition hover:shadow-md hover:-translate-y-0.5', k.bg, k.border)}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{k.label}</p>
            <p className="mt-2 text-xl font-extrabold tracking-tight">{k.value}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{k.sub}</p>
            <div className={cn('absolute -right-4 -top-4 h-20 w-20 rounded-full bg-gradient-to-br opacity-10', k.grad)} />
          </div>
        ))}
      </div>

      {/* ── Controls ── */}
      <div className="mb-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-1 min-w-[280px]">
          {/* Search box */}
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search voucher code, recipient number, sender…"
              className="w-full h-10 pl-9 pr-8 rounded-xl border border-border bg-card text-sm font-medium outline-none transition focus:border-primary focus:ring-1 focus:ring-primary/20 placeholder:text-muted-foreground"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 h-5 w-5 grid place-items-center text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filter Icon Popover (Status multi-select, Channel, Created At, Activation Date & Time, Redeemed At) */}
          <VoucherFilterPopover
            statusFilters={statusFilters}
            onStatusChange={(statuses) => setStatusFilters(statuses)}
            channelFilter={channelFilter}
            onChannelChange={(ch) => setChannelFilter(ch)}
            createdDateFilter={dateFilter}
            createdDateRange={dateRange}
            onCreatedDateChange={(type, range) => {
              setDateFilter(type);
              setDateRange(range);
              setPage(1);
            }}
            activatedDateFilter={activatedDateFilter}
            activatedDateRange={activatedDateRange}
            onActivatedDateChange={(type, range) => {
              setActivatedDateFilter(type);
              setActivatedDateRange(range);
              setPage(1);
            }}
            redeemedDateFilter={redeemedDateFilter}
            redeemedDateRange={redeemedDateRange}
            onRedeemedDateChange={(type, range) => {
              setRedeemedDateFilter(type);
              setRedeemedDateRange(range);
              setPage(1);
            }}
            onReset={() => {
              setStatusFilters([]);
              setChannelFilter('all');
              setDateFilter('all');
              setDateRange({});
              setActivatedDateFilter('all');
              setActivatedDateRange({});
              setRedeemedDateFilter('all');
              setRedeemedDateRange({});
            }}
          />

          <button
            onClick={fetchVouchers}
            disabled={loading}
            className="flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold shadow-sm hover:bg-muted/50 transition disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </button>

          {/* Sales Reports dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setSalesMenuOpen((o) => !o)}
              className="flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold shadow-sm hover:bg-muted/50 transition"
              title="Sales Reports"
            >
              <TrendingUp className="h-4 w-4 text-primary" />
              <span>Sales Report</span>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
            {salesMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setSalesMenuOpen(false)} />
                <div className="absolute right-0 top-full mt-2 z-50 w-48 overflow-hidden rounded-2xl border border-border bg-card py-1.5 shadow-2xl">
                  {([['daily', 'Daily Report'], ['weekly', 'Weekly Report'], ['monthly', 'Monthly Report'], ['custom', 'Custom Date']] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => { setSalesPeriod(key); setSalesMenuOpen(false); }}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-foreground hover:bg-muted/60 transition cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5 text-muted-foreground" /> {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <MyReferralLinkButton />
        <button
          onClick={() => setShowCreate(true)}
          className="flex h-10 items-center gap-2 rounded-xl bg-primary hover:bg-primary/90 px-5 text-sm font-bold text-white shadow-sm transition active:scale-[0.98] shrink-0"
        >
          <Gift className="h-4 w-4" />
          New Voucher
        </button>
      </div>

      {/* ── Active Date / Channel / Status Filter Badges ── */}
      <div className="flex flex-wrap items-center gap-2">
        <DateFilterActiveBadge
          labelPrefix="Created At:"
          dateFilter={dateFilter}
          dateRange={dateRange}
          onClear={() => {
            setDateFilter('all');
            setDateRange({});
            setPage(1);
          }}
        />
        <DateFilterActiveBadge
          labelPrefix="Activation:"
          dateFilter={activatedDateFilter}
          dateRange={activatedDateRange}
          onClear={() => {
            setActivatedDateFilter('all');
            setActivatedDateRange({});
            setPage(1);
          }}
        />
        <DateFilterActiveBadge
          labelPrefix="Redeemed At:"
          dateFilter={redeemedDateFilter}
          dateRange={redeemedDateRange}
          onClear={() => {
            setRedeemedDateFilter('all');
            setRedeemedDateRange({});
            setPage(1);
          }}
        />
        {statusFilters.length > 0 && statusFilters.length < 7 && (
          <div className="flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary animate-in fade-in">
            <span>Status: {statusFilters.join(', ')}</span>
            <button
              type="button"
              onClick={() => setStatusFilters([])}
              className="hover:text-primary/70 transition-colors ml-0.5"
              title="Clear status filter"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {channelFilter !== 'all' && (
          <div className="flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary animate-in fade-in">
            <CreditCard className="h-3 w-3" />
            <span>
              Channel: {channelFilter === 'ushweb' ? 'USHWeb' : channelFilter === 'desk' ? 'Desk' : channelFilter === 'ushspa' ? 'USHSpa' : channelFilter}
            </span>
            <button
              type="button"
              onClick={() => setChannelFilter('all')}
              className="hover:text-primary/70 transition-colors ml-0.5"
              title="Clear channel filter"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ── Loading (first load only; later page changes keep the table visible) ── */}
      {loading && vouchers.length === 0 && (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-border/60 bg-card py-20">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <span className="text-sm font-semibold text-muted-foreground">Loading vouchers…</span>
        </div>
      )}

      {/* ── Error ── */}
      {!loading && error && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/40 bg-destructive/5 px-6 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-destructive" />
          <p className="text-sm font-semibold text-destructive">{error}</p>
          <button
            onClick={fetchVouchers}
            className="flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-muted transition"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      {/* ── Empty ── */}
      {!loading && !error && vouchers.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border/60 bg-card py-20 text-center">
          <Gift className="h-12 w-12 text-muted-foreground/30 mb-4" />
          <p className="text-sm font-semibold text-muted-foreground">
            {!hasActiveFilters
              ? 'No vouchers found'
              : searchQuery.trim()
              ? `No vouchers match "${searchQuery}"`
              : 'No vouchers match the selected filter'}
          </p>
          {(searchQuery.trim() || statusFilters.length > 0 || channelFilter !== 'all' || createdByFilter !== 'all' || dateFilter !== 'all' || redeemedDateFilter !== 'all') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setStatusFilters([]);
                setChannelFilter('all');
                setCreatedByFilter('all');
                setDateFilter('all');
                setDateRange({});
                setRedeemedDateFilter('all');
                setRedeemedDateRange({});
              }}
              className="mt-3 text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* ── Table (Responsive: Desktop / Tab-iPad / Mobile) ── */}
      {!error && vouchers.length > 0 && (
        <div className="rounded-2xl border border-border/80 bg-card shadow-sm overflow-hidden">
          {/* ── 1. Desktop View (hidden xl:block): voucher code/number in one column, creation date, activation date, expire date, sender name, recipient name, Payment Through, amount, status ── */}
          <div className={cn('hidden xl:block overflow-x-auto min-h-[300px] pb-32 transition-opacity', loading && 'opacity-60')}>
            <table className="w-full min-w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border/60 bg-muted/30">
                  <th className="w-10 px-3 py-3 text-center align-middle first:rounded-tl-2xl">
                    <input
                      type="checkbox"
                      checked={isAllPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomePageSelected;
                      }}
                      onChange={handleToggleSelectAllPage}
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer"
                      title="Select all on page"
                    />
                  </th>
                  {[
                    'Voucher Code / Number', 'Creation Date', 'Activation Date', 'Expire Date',
                    'Sender Name', 'Recipient Name', 'Payment Through', 'Amount', 'Status',
                  ].map(col => (
                    <th
                      key={col}
                      className="whitespace-nowrap py-3 pl-4 pr-5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground last:rounded-tr-2xl text-left"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {paginatedVouchers.map(v => {
                  const cfg = statusCfg(v.status);
                  const expired = v.expire_date && new Date(v.expire_date) < new Date();
                  const senderName = v.sender_data?.name || v.sender_details?.name;
                  const recipientName = v.recipient_data?.name || v.recipient_details?.name;
                  const recipientPhone = v.recipient_phone || v.recipient_data?.phone_number || v.recipient_details?.phone_number;
                  const isRedeemed = v.status?.toLowerCase() !== 'partially_redeemed' && (v.status?.toLowerCase() === 'redeemed' || Boolean(v.redeemed_at));
                  const isPending =
                    v.status?.toLowerCase() === 'pending' ||
                    v.status?.toLowerCase() === 'payment_pending' ||
                    v.status?.toLowerCase() === 'created' ||
                    v.status?.toLowerCase().includes('pending');
                  const canShare = !isRedeemed && !isPending;
                  const activationDate = v.activation_datetime || (v as any).activated_at || (v as any).activation_date;

                  return (
                    <tr
                      key={v.id}
                      className={cn('transition hover:bg-muted/20', selectedIds.has(v.id) && 'bg-primary/5 hover:bg-primary/10')}
                    >
                      {/* Selection Checkbox */}
                      <td className="w-10 px-3 py-3 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(v.id)}
                          onChange={(e) => handleToggleSelect(v.id, e)}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer"
                        />
                      </td>

                      {/* Voucher Code / Number */}
                      <td
                        onClick={() => handleOpenVoucher(v)}
                        onMouseEnter={() => { if (!String(v.status || '').toLowerCase().includes('pending')) void fetchVoucherFull<Voucher>(v.id).catch(() => undefined); }}
                        className={cn('px-4 py-3 align-top whitespace-nowrap cursor-pointer group hover:bg-muted/30 transition-colors', openingId === v.id && 'opacity-50 pointer-events-none')}
                        title="View voucher details"
                      >
                        <div className="flex items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 font-bold text-foreground group-hover:text-primary font-mono text-[12px] transition-colors">
                            <Eye className="h-3.5 w-3.5 text-primary group-hover:scale-110 transition-transform shrink-0" />
                            <span className="group-hover:underline underline-offset-2">
                              {v.secret_code || v.voucher_number || '—'}
                            </span>
                          </div>
                          {canShare && (
                            <VoucherShareDropdown
                              voucher={v}
                              iconOnly
                              onSelectChannel={(voucher, channel) => {
                                setShareChannel(channel);
                                setShareVoucher(voucher);
                              }}
                              onCopyUrl={handleCopyPublicUrl}
                            />
                          )}
                        </div>
                        {canViewVoucherNumber && Boolean(v.voucher_number) && v.voucher_number !== v.secret_code && (
                          <p className="text-[11px] font-mono font-semibold text-primary/80 mt-0.5 tracking-tight" title="Voucher Number">
                            {v.voucher_number}
                          </p>
                        )}
                      </td>

                      {/* Creation Date */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="text-[12px] font-medium tabular-nums text-foreground">
                          {v.created_at ? formatDateTime(v.created_at) : '—'}
                        </p>
                      </td>

                      {/* Activation Date */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="text-[12px] font-medium tabular-nums text-foreground">
                          {activationDate ? formatDateTime(activationDate) : '—'}
                        </p>
                      </td>

                      {/* Expire Date */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {v.status?.toLowerCase() === 'scheduled' && v.scheduled_delivery_at ? (
                          <div>
                            <span className="text-[10px] uppercase font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> Deliver At
                            </span>
                            <p className="text-[12px] font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                              {new Date(v.scheduled_delivery_at).toLocaleString('en-GB', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                                timeZone: 'Asia/Kuwait',
                              })}
                            </p>
                          </div>
                        ) : (
                          <p className={cn('text-[12px] font-medium tabular-nums whitespace-nowrap', expired && v.status !== 'redeemed' ? 'text-rose-600 dark:text-rose-400' : '')}>
                            {fmtDate(v.expire_date)}
                          </p>
                        )}
                      </td>

                      {/* Sender Name */}
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-1.5">
                          <div className="grid h-6 w-6 place-items-center rounded-full bg-primary/10 text-primary font-bold text-[10px] shrink-0">
                            {initials(senderName)}
                          </div>
                          <p className="font-semibold text-foreground text-xs truncate max-w-[130px]">{senderName || '—'}</p>
                        </div>
                      </td>

                      {/* Recipient Name */}
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-1.5">
                          <div className="grid h-6 w-6 place-items-center rounded-full bg-violet-500/10 text-violet-600 font-bold text-[10px] shrink-0">
                            {initials(recipientName)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground text-xs truncate max-w-[130px]">{recipientName || '—'}</p>
                            {recipientPhone && (
                              <p className="text-[11px] text-muted-foreground">{recipientPhone}</p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Payment Through */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {(() => {
                          const ptCfg = getPaymentThroughConfig(v.payment_through);
                          if (!ptCfg) {
                            return <span className="text-muted-foreground text-xs font-medium">—</span>;
                          }
                          return (
                            <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap border', ptCfg.badgeClass)}>
                              <span className={cn('h-1.5 w-1.5 rounded-full', ptCfg.dotClass)} />
                              {ptCfg.label}
                            </span>
                          );
                        })()}
                      </td>

                      {/* Amount */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="text-[13px] font-extrabold text-primary tabular-nums leading-snug">
                          {fmtMoney(v.total_amount, v.currency)}
                        </p>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap', cfg.pill)}>
                          <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} />
                          {cfg.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="h-28 pointer-events-none" aria-hidden="true" />
          </div>

          {/* ── 2. Tab/iPad View (hidden md:block xl:hidden): existing page with Payment Through removed & activation date in voucher code column ── */}
          <div className={cn('hidden md:block xl:hidden overflow-x-auto min-h-[300px] pb-32 transition-opacity', loading && 'opacity-60')}>
            <table className="w-full min-w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border/60 bg-muted/30">
                  <th className="w-10 px-3 py-3 text-center align-middle first:rounded-tl-2xl">
                    <input
                      type="checkbox"
                      checked={isAllPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomePageSelected;
                      }}
                      onChange={handleToggleSelectAllPage}
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer"
                      title="Select all on page"
                    />
                  </th>
                  {[
                    'Voucher Code', 'Sender → Recipient', 'Service',
                    'Price & Duration', 'Expires', 'Status',
                  ].map(col => (
                    <th
                      key={col}
                      className="whitespace-nowrap py-3 pl-4 pr-5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground last:rounded-tr-2xl text-left"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {paginatedVouchers.map(v => {
                  const cfg = statusCfg(v.status);
                  const expired = v.expire_date && new Date(v.expire_date) < new Date();
                  const senderName = v.sender_data?.name || v.sender_details?.name;
                  const recipientName = v.recipient_data?.name || v.recipient_details?.name;
                  const recipientPhone = v.recipient_phone || v.recipient_data?.phone_number || v.recipient_details?.phone_number;
                  const isRedeemed = v.status?.toLowerCase() !== 'partially_redeemed' && (v.status?.toLowerCase() === 'redeemed' || Boolean(v.redeemed_at));
                  const isPending =
                    v.status?.toLowerCase() === 'pending' ||
                    v.status?.toLowerCase() === 'payment_pending' ||
                    v.status?.toLowerCase() === 'created' ||
                    v.status?.toLowerCase().includes('pending');
                  const canShare = !isRedeemed && !isPending;
                  const activationDate = v.activation_datetime || (v as any).activated_at || (v as any).activation_date;

                  return (
                    <tr
                      key={v.id}
                      className={cn('transition hover:bg-muted/20', selectedIds.has(v.id) && 'bg-primary/5 hover:bg-primary/10')}
                    >
                      {/* Selection Checkbox */}
                      <td className="w-10 px-3 py-3 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(v.id)}
                          onChange={(e) => handleToggleSelect(v.id, e)}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer"
                        />
                      </td>

                      {/* Voucher Code (with activation date in place of creation date) */}
                      <td
                        onClick={() => handleOpenVoucher(v)}
                        onMouseEnter={() => { if (!String(v.status || '').toLowerCase().includes('pending')) void fetchVoucherFull<Voucher>(v.id).catch(() => undefined); }}
                        className={cn('px-4 py-3 align-top whitespace-nowrap cursor-pointer group hover:bg-muted/30 transition-colors', openingId === v.id && 'opacity-50 pointer-events-none')}
                        title="View voucher details"
                      >
                        <div className="flex items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 font-bold text-foreground group-hover:text-primary font-mono text-[12px] transition-colors">
                            <Eye className="h-3.5 w-3.5 text-primary group-hover:scale-110 transition-transform shrink-0" />
                            <span className="group-hover:underline underline-offset-2">
                              {v.secret_code || v.voucher_number || '—'}
                            </span>
                          </div>
                          {canShare && (
                            <VoucherShareDropdown
                              voucher={v}
                              iconOnly
                              onSelectChannel={(voucher, channel) => {
                                setShareChannel(channel);
                                setShareVoucher(voucher);
                              }}
                              onCopyUrl={handleCopyPublicUrl}
                            />
                          )}
                        </div>
                        {canViewVoucherNumber && Boolean(v.voucher_number) && v.voucher_number !== v.secret_code && (
                          <p className="text-[11px] font-mono font-semibold text-primary/80 mt-0.5 tracking-tight" title="Voucher Number">
                            {v.voucher_number}
                          </p>
                        )}
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {activationDate ? formatDateTime(activationDate) : '—'}
                        </p>
                      </td>

                      {/* Sender → Recipient */}
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-1.5 mb-1">
                          <div className="grid h-6 w-6 place-items-center rounded-full bg-primary/10 text-primary font-bold text-[10px] shrink-0">
                            {initials(senderName)}
                          </div>
                          <p className="font-semibold text-foreground text-xs truncate max-w-[120px]">{senderName || '—'}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <ArrowRight className="h-3 w-3 text-muted-foreground ml-0.5" />
                          <div className="grid h-6 w-6 place-items-center rounded-full bg-violet-500/10 text-violet-600 font-bold text-[10px] shrink-0">
                            {initials(recipientName)}
                          </div>
                          <p className="font-semibold text-foreground text-xs truncate max-w-[120px]">{recipientName || '—'}</p>
                        </div>
                        {recipientPhone && (
                          <p className="text-[11px] text-muted-foreground ml-7">{recipientPhone}</p>
                        )}
                      </td>

                      {/* Service */}
                      <td className="px-4 py-3 align-top min-w-[150px]">
                        <p className="font-semibold text-[13px] line-clamp-2 leading-snug">
                          {(v.services?.length ?? 0) > 1
                            ? v.services!.map((sv) => sv.service_data?.name).filter(Boolean).join(' + ')
                            : (v.service_data?.name ?? '—')}
                        </p>
                        {v.service_data?.service_types?.[0]?.name && (
                          <p className="text-[10px] text-muted-foreground mt-0.5">{v.service_data.service_types[0].name}</p>
                        )}
                      </td>

                      {/* Price & Duration */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="text-[13px] font-extrabold text-primary tabular-nums leading-snug">
                          {fmtMoney(v.total_amount, v.currency)}
                        </p>
                        <div className="flex items-center gap-1 mt-0.5 text-[11px] font-semibold text-muted-foreground">
                          <Timer className="h-3 w-3 text-muted-foreground shrink-0" />
                          <span>{getVoucherTotalDuration(v)} min</span>
                        </div>
                      </td>

                      {/* Expires */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {v.status?.toLowerCase() === 'scheduled' && v.scheduled_delivery_at ? (
                          <div>
                            <span className="text-[10px] uppercase font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> Deliver At
                            </span>
                            <p className="text-[12px] font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                              {new Date(v.scheduled_delivery_at).toLocaleString('en-GB', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                                timeZone: 'Asia/Kuwait',
                              })}
                            </p>
                          </div>
                        ) : (
                          <p className={cn('text-[12px] font-medium tabular-nums whitespace-nowrap', expired && v.status !== 'redeemed' ? 'text-rose-600 dark:text-rose-400' : '')}>
                            {fmtDate(v.expire_date)}
                          </p>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap', cfg.pill)}>
                          <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} />
                          {cfg.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="h-28 pointer-events-none" aria-hidden="true" />
          </div>

          {/* ── 3. Mobile View (block md:hidden): voucher code, activation date, expire date, sender name, recipient name, amount, status only ── */}
          <div className={cn('block md:hidden overflow-x-auto min-h-[300px] pb-32 transition-opacity', loading && 'opacity-60')}>
            <table className="w-full min-w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border/60 bg-muted/30">
                  <th className="w-10 px-3 py-3 text-center align-middle first:rounded-tl-2xl">
                    <input
                      type="checkbox"
                      checked={isAllPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomePageSelected;
                      }}
                      onChange={handleToggleSelectAllPage}
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer"
                      title="Select all on page"
                    />
                  </th>
                  {[
                    'Voucher Code', 'Activation Date', 'Expire Date',
                    'Sender Name', 'Recipient Name', 'Amount', 'Status',
                  ].map(col => (
                    <th
                      key={col}
                      className="whitespace-nowrap py-3 pl-4 pr-5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground last:rounded-tr-2xl text-left"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {paginatedVouchers.map(v => {
                  const cfg = statusCfg(v.status);
                  const expired = v.expire_date && new Date(v.expire_date) < new Date();
                  const senderName = v.sender_data?.name || v.sender_details?.name;
                  const recipientName = v.recipient_data?.name || v.recipient_details?.name;
                  const recipientPhone = v.recipient_phone || v.recipient_data?.phone_number || v.recipient_details?.phone_number;
                  const isRedeemed = v.status?.toLowerCase() !== 'partially_redeemed' && (v.status?.toLowerCase() === 'redeemed' || Boolean(v.redeemed_at));
                  const isPending =
                    v.status?.toLowerCase() === 'pending' ||
                    v.status?.toLowerCase() === 'payment_pending' ||
                    v.status?.toLowerCase() === 'created' ||
                    v.status?.toLowerCase().includes('pending');
                  const canShare = !isRedeemed && !isPending;
                  const activationDate = v.activation_datetime || (v as any).activated_at || (v as any).activation_date;

                  return (
                    <tr
                      key={v.id}
                      className={cn('transition hover:bg-muted/20', selectedIds.has(v.id) && 'bg-primary/5 hover:bg-primary/10')}
                    >
                      {/* Selection Checkbox */}
                      <td className="w-10 px-3 py-3 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(v.id)}
                          onChange={(e) => handleToggleSelect(v.id, e)}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer"
                        />
                      </td>

                      {/* Voucher Code */}
                      <td
                        onClick={() => handleOpenVoucher(v)}
                        onMouseEnter={() => { if (!String(v.status || '').toLowerCase().includes('pending')) void fetchVoucherFull<Voucher>(v.id).catch(() => undefined); }}
                        className={cn('px-4 py-3 align-top whitespace-nowrap cursor-pointer group hover:bg-muted/30 transition-colors', openingId === v.id && 'opacity-50 pointer-events-none')}
                        title="View voucher details"
                      >
                        <div className="flex items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 font-bold text-foreground group-hover:text-primary font-mono text-[12px] transition-colors">
                            <Eye className="h-3.5 w-3.5 text-primary group-hover:scale-110 transition-transform shrink-0" />
                            <span className="group-hover:underline underline-offset-2">
                              {v.secret_code || v.voucher_number || '—'}
                            </span>
                          </div>
                          {canShare && (
                            <VoucherShareDropdown
                              voucher={v}
                              iconOnly
                              onSelectChannel={(voucher, channel) => {
                                setShareChannel(channel);
                                setShareVoucher(voucher);
                              }}
                              onCopyUrl={handleCopyPublicUrl}
                            />
                          )}
                        </div>
                        {canViewVoucherNumber && Boolean(v.voucher_number) && v.voucher_number !== v.secret_code && (
                          <p className="text-[11px] font-mono font-semibold text-primary/80 mt-0.5 tracking-tight" title="Voucher Number">
                            {v.voucher_number}
                          </p>
                        )}
                      </td>

                      {/* Activation Date */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="text-[12px] font-medium tabular-nums text-foreground">
                          {activationDate ? fmtDate(activationDate) : '—'}
                        </p>
                      </td>

                      {/* Expire Date */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className={cn('text-[12px] font-medium tabular-nums whitespace-nowrap', expired && v.status !== 'redeemed' ? 'text-rose-600 dark:text-rose-400' : '')}>
                          {fmtDate(v.expire_date)}
                        </p>
                      </td>

                      {/* Sender Name */}
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-1.5">
                          <div className="grid h-6 w-6 place-items-center rounded-full bg-primary/10 text-primary font-bold text-[10px] shrink-0">
                            {initials(senderName)}
                          </div>
                          <p className="font-semibold text-foreground text-xs truncate max-w-[120px]">{senderName || '—'}</p>
                        </div>
                      </td>

                      {/* Recipient Name */}
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-1.5">
                          <div className="grid h-6 w-6 place-items-center rounded-full bg-violet-500/10 text-violet-600 font-bold text-[10px] shrink-0">
                            {initials(recipientName)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground text-xs truncate max-w-[120px]">{recipientName || '—'}</p>
                            {recipientPhone && (
                              <p className="text-[11px] text-muted-foreground">{recipientPhone}</p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Amount */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="text-[13px] font-extrabold text-primary tabular-nums leading-snug">
                          {fmtMoney(v.total_amount, v.currency)}
                        </p>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap', cfg.pill)}>
                          <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} />
                          {cfg.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="h-28 pointer-events-none" aria-hidden="true" />
          </div>

          {/* Table footer / Pagination */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 border-t border-border/40 bg-muted/20 px-5 py-3">
            {/* Left: Summary & page size selector */}
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span>
                Showing{' '}
                <strong className="text-foreground font-semibold">
                  {totalCount === 0 ? 0 : (page - 1) * pageSize + 1}
                </strong>
                –
                <strong className="text-foreground font-semibold">
                  {Math.min(page * pageSize, totalCount)}
                </strong>{' '}
                of <strong className="text-foreground font-semibold">{totalCount.toLocaleString()}</strong> vouchers
              </span>

              <div className="h-4 w-[1px] bg-border/80 hidden sm:block" />

              <div className="flex items-center gap-1.5">
                <span>Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-8 rounded-lg border border-border bg-muted/40 px-2 text-xs font-semibold text-foreground outline-none transition focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer"
                >
                  {[10, 20, 50, 100].map((sz) => (
                    <option key={sz} value={sz}>{sz}</option>
                  ))}
                </select>
              </div>

              <div className="h-4 w-[1px] bg-border/80 hidden lg:block" />

              <div className="hidden lg:flex items-center gap-1.5">
                <Hash className="h-3 w-3 text-muted-foreground" />
                <span>
                  Total value:{' '}
                  <span className="font-bold text-primary">
                    {stats.amountTotal.toFixed(3)} {stats.currency}
                  </span>
                </span>
              </div>
            </div>

            {/* Right: Page navigation buttons and jump */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mr-2">
                <span>Go to:</span>
                <input
                  type="number"
                  min={1}
                  max={totalPages}
                  defaultValue={page}
                  key={`jump-${page}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const val = Number((e.target as HTMLInputElement).value);
                      if (val >= 1 && val <= totalPages) setPage(val);
                    }
                  }}
                  onBlur={(e) => {
                    const val = Number(e.target.value);
                    if (val >= 1 && val <= totalPages && val !== page) setPage(val);
                  }}
                  className="h-8 w-14 rounded-lg border border-border bg-card px-2 text-center text-xs font-semibold text-foreground outline-none transition focus:border-primary focus:ring-1 focus:ring-primary/20"
                />
              </div>

              <button
                onClick={() => setPage(1)}
                disabled={page === 1}
                title="First page"
                aria-label="First page"
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer',
                  page === 1
                    ? 'border-border/40 text-muted-foreground/30 cursor-not-allowed'
                    : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground active:scale-95'
                )}
              >
                <ChevronsLeft className="h-4 w-4" />
              </button>

              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                title="Previous page"
                aria-label="Previous page"
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer',
                  page <= 1
                    ? 'border-border/40 text-muted-foreground/30 cursor-not-allowed'
                    : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground active:scale-95'
                )}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-1">
                {getPageNumbers(page, totalPages).map((p, idx) => {
                  if (p === 'ellipsis') {
                    return (
                      <span key={`ellipsis-${idx}`} className="px-1 text-xs text-muted-foreground select-none">…</span>
                    );
                  }
                  const isCurrent = p === page;
                  return (
                    <button
                      key={`page-${p}`}
                      onClick={() => setPage(p)}
                      className={cn(
                        'flex h-8 min-w-8 px-2 items-center justify-center rounded-xl text-xs font-semibold transition active:scale-95 cursor-pointer',
                        isCurrent
                          ? 'bg-primary text-white shadow-sm'
                          : 'border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                title="Next page"
                aria-label="Next page"
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer',
                  page >= totalPages
                    ? 'border-border/40 text-muted-foreground/30 cursor-not-allowed'
                    : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground active:scale-95'
                )}
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <button
                onClick={() => setPage(totalPages)}
                disabled={page === totalPages}
                title="Last page"
                aria-label="Last page"
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer',
                  page === totalPages
                    ? 'border-border/40 text-muted-foreground/30 cursor-not-allowed'
                    : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground active:scale-95'
                )}
              >
                <ChevronsRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Detail Modal ── */}
      {selectedVoucher && (
        <VoucherDetailModal
          voucher={selectedVoucher}
          token={token}
          employeeMap={employeeMap}
          onClose={() => setSelectedVoucher(null)}
          onShare={(v, channel) => {
            setSelectedVoucher(null);
            setShareChannel(channel);
            setShareVoucher(v);
          }}
          onCopyUrl={handleCopyPublicUrl}
          onReschedule={handleOpenReschedule}
          onRedeem={handleOpenRedeem}
          onRefresh={fetchVouchers}
        />
      )}

      {/* ── Redeem Voucher Modal ── */}
      {redeemVoucher && (
        <RedeemVoucherModal
          voucher={redeemVoucher}
          invoiceNumber={redeemVoucher.invoice_number || (redeemVoucher.payment_data as any)?.invoice_number || null}
          paymentNumber={redeemVoucher.payment_number || (redeemVoucher.payment_data as any)?.payment_number || null}
          token={token || undefined}
          initialAvailabilitiesPromise={initialRedeemAvailabilitiesPromise}
          onClose={() => {
            setRedeemVoucher(null);
            setInitialRedeemAvailabilitiesPromise(null);
          }}
          onSuccess={() => {
            setRedeemVoucher(null);
            setInitialRedeemAvailabilitiesPromise(null);
            fetchVouchers();
          }}
        />
      )}

      {/* ── Reschedule Booking Modal ── */}
      {rescheduleBookingId && (
        <RescheduleBookingModal
          bookingId={rescheduleBookingId}
          initialBooking={rescheduleInitialBooking}
          token={token || undefined}
          onClose={() => {
            setRescheduleBookingId(null);
            setRescheduleInitialBooking(null);
          }}
          onSuccess={() => {
            setRescheduleBookingId(null);
            setRescheduleInitialBooking(null);
            fetchVouchers();
          }}
        />
      )}

      {/* ── Share Reminder Modal ── */}
      {shareVoucher && (
        <ShareVoucherModal
          voucher={shareVoucher}
          channel={shareChannel}
          onClose={() => setShareVoucher(null)}
          onSend={handleSendReminder}
        />
      )}

      {/* ── Create Voucher Modal ── */}
      {showCreate && token && (
        <CreateVoucherModal
          token={token}
          onClose={() => setShowCreate(false)}
          onSuccess={() => { setShowCreate(false); fetchVouchers(); }}
        />
      )}

      {/* ── Voucher details load error ── */}
      {openError && (
        <div className="fixed bottom-6 left-6 z-50 flex items-center gap-3 rounded-2xl border border-destructive/30 bg-card/95 backdrop-blur-md p-4 shadow-2xl max-w-md">
          <AlertCircle className="h-5 w-5 shrink-0 text-destructive" />
          <p className="text-xs font-semibold text-destructive">{openError}</p>
          <button type="button" onClick={() => setOpenError(null)} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted transition" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ── Copy URL Floating Toast ── */}
      {copyAlert && (
        <div className="fixed bottom-6 left-6 z-50 flex items-center gap-3.5 rounded-2xl border border-primary/30 bg-card/95 backdrop-blur-md p-4 shadow-2xl max-w-md animate-in fade-in slide-in-from-bottom-5 duration-300">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Check className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-foreground">Gift Voucher Message Copied to Clipboard</p>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate font-mono">
              Voucher #{copyAlert.voucherCode}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCopyAlert(null)}
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted transition"
            aria-label="Dismiss copy alert"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ── Success Alert Floating Toast ── */}
      {successAlert && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3.5 rounded-2xl border border-emerald-500/30 bg-card/95 backdrop-blur-md p-4 shadow-2xl max-w-md animate-in fade-in slide-in-from-bottom-5 duration-300">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-foreground">
              Reminder Sent Successfully{successAlert.channel ? ` via ${successAlert.channel === 'sms' ? 'SMS' : 'WhatsApp'}` : ''}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Reminder message for voucher{' '}
              <span className="font-mono font-bold text-foreground">{successAlert.voucherCode}</span>{' '}
              has been sent to{' '}
              <span className="font-semibold text-foreground">{successAlert.recipientName}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSuccessAlert(null)}
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted transition"
            aria-label="Dismiss alert"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ── Sticky Bulk Actions Bar ── */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-2xl border border-primary/30 bg-card/95 backdrop-blur-md px-5 py-3 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center gap-2 pr-3 border-r border-border/60 text-xs">
            <span className="font-bold text-foreground">{selectedIds.size}</span>
            <span className="text-muted-foreground">selected</span>
            {selectedIds.size < totalCount && (
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                disabled={selectingAll}
                className="text-[11px] text-primary hover:underline font-semibold ml-1 cursor-pointer disabled:opacity-60"
              >
                {selectingAll ? 'Selecting…' : `Select all ${totalCount}`}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {canUpdateVoucherStatus && (
              <button
                type="button"
                onClick={() => setShowBulkStatusModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer shadow-xs"
              >
                <RefreshCw className="h-3.5 w-3.5 text-primary" />
                <span>Update Status</span>
              </button>
            )}

            {canGenerateVoucherReport && (
              <button
                type="button"
                onClick={() => setShowReportModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer shadow-xs"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                <span>Generate Report</span>
              </button>
            )}

            {canDeleteGiftVoucher && (
              <button
                type="button"
                onClick={() => setShowBulkDeleteModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive hover:bg-destructive/20 transition cursor-pointer shadow-xs"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleClearSelection}
              className="grid h-7 w-7 place-items-center rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer ml-1"
              title="Clear selection"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ── Bulk Status Modal ── */}
      {showBulkStatusModal && (
        <BulkUpdateStatusModal
          selectedCount={selectedIds.size}
          onClose={() => setShowBulkStatusModal(false)}
          onSubmit={handleBulkUpdateStatus}
        />
      )}

      {/* ── Bulk Delete Modal ── */}
      {showBulkDeleteModal && (
        <BulkDeleteModal
          selectedVouchers={selectedVoucherRows}
          onClose={() => setShowBulkDeleteModal(false)}
          onConfirm={handleBulkDelete}
        />
      )}

      {/* ── Voucher Report Modal ── */}
      {showReportModal && (
        <VoucherReportModal
          selectedVouchers={selectedVoucherRows}
          allFilteredCount={totalCount}
          loadReportRows={() => fetchAllVoucherRows<Voucher>(listFilters, { view: 'report' })}
          employeeMap={employeeMap}
          onClose={() => setShowReportModal(false)}
        />
      )}

      {/* ── Voucher Sales Report Modal ── */}
      {salesPeriod && (
        <VoucherSalesReportModal
          period={salesPeriod}
          vouchers={[]}
          loadVouchers={(from, to) =>
            fetchAllVoucherRows<Voucher>(
              { statuses: [], channel: 'all', createdBy: 'all', q: '' },
              { view: 'report', extra: { period_from: from, period_to: to } }
            )
          }
          restrictedBranchId={reportBranchId}
          restrictedBranchName={reportBranchName}
          onClose={() => setSalesPeriod(null)}
        />
      )}
    </DashboardShell>
  );
}
