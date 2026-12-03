'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays, Filter, Download, Printer, RefreshCw, Search, X,
  Building2, Check, RotateCcw, Loader2, AlertCircle, ChevronLeft,
  ChevronRight, CreditCard, Layers, FileSpreadsheet, FileText,
} from 'lucide-react';
import { DashboardShell } from '@/components/dashboard/shell';
import { PageHeader } from '@/components/dashboard/page-header';
import { cn } from '@/lib/utils';
import { authedFetch } from '@/lib/authedFetch';
import { normalise, type Booking } from '@/components/bookings/BookingDetailPopup';
import { BookingDetailModal } from '@/components/bookings/BookingDetailModal';
import { normalizeBranchName } from '@/lib/branches';
import { useAppSelector } from '@/store/hooks';

// ── Types ──────────────────────────────────────────────────────────────────────

type ItemCategoryKey = 'spa' | 'voucher' | 'course';
type PaymentTypeKey = 'gift_voucher' | 'service';
type ExportReportFormat = 'xlsx' | 'csv';
type ReportFieldCategory = 'General' | 'Service' | 'Financial' | 'Parties' | 'Audit';

interface BookingSalesReportField {
  id: string;
  label: string;
  category: ReportFieldCategory;
  defaultSelected: boolean;
  numeric?: boolean;
}

const BOOKING_SALES_REPORT_FIELDS: BookingSalesReportField[] = [
  // General
  { id: 'date', label: 'Date', category: 'General', defaultSelected: true },
  { id: 'document', label: 'Document / Booking #', category: 'General', defaultSelected: true },
  { id: 'branch_name', label: 'Branch', category: 'General', defaultSelected: true },
  { id: 'item_label', label: 'Item Category', category: 'General', defaultSelected: true },
  { id: 'payment_type', label: 'Payment Type', category: 'General', defaultSelected: true },
  { id: 'booking_type', label: 'Booking Type', category: 'General', defaultSelected: false },
  { id: 'status', label: 'Status', category: 'General', defaultSelected: false },

  // Service
  { id: 'description', label: 'Description / Services', category: 'Service', defaultSelected: true },
  { id: 'therapists', label: 'Staff / Therapists', category: 'Service', defaultSelected: true },
  { id: 'qty', label: 'Qty', category: 'Service', defaultSelected: true, numeric: true },
  { id: 'duration', label: 'Duration (min)', category: 'Service', defaultSelected: false, numeric: true },

  // Financial
  { id: 'cost', label: 'Cost', category: 'Financial', defaultSelected: true, numeric: true },
  { id: 'disc', label: 'Discount', category: 'Financial', defaultSelected: true, numeric: true },
  { id: 'discount_requested_by', label: 'Discount Requested By', category: 'Financial', defaultSelected: false },
  { id: 'profit_pct', label: 'Profit %', category: 'Financial', defaultSelected: true },
  { id: 'total', label: 'Final Total', category: 'Financial', defaultSelected: true, numeric: true },
  { id: 'currency', label: 'Currency', category: 'Financial', defaultSelected: true },
  { id: 'payment_provider', label: 'Payment Provider', category: 'Financial', defaultSelected: false },
  { id: 'payment_method', label: 'Payment Method', category: 'Financial', defaultSelected: false },
  { id: 'payment_through', label: 'Sales Channel', category: 'Financial', defaultSelected: false },
  { id: 'invoice_number', label: 'Invoice Number', category: 'Financial', defaultSelected: false },
  { id: 'payment_number', label: 'Payment Number', category: 'Financial', defaultSelected: false },

  // Parties
  { id: 'client', label: 'Client Name', category: 'Parties', defaultSelected: true },
  { id: 'client_phone', label: 'Client Phone', category: 'Parties', defaultSelected: false },
  { id: 'voucher_number', label: 'Voucher Number', category: 'Parties', defaultSelected: false },

  // Audit
  { id: 'created_by', label: 'Created By', category: 'Audit', defaultSelected: false },
  { id: 'completed_at', label: 'Completed At', category: 'Audit', defaultSelected: false },
];

const REPORT_FIELD_CATEGORIES: ReportFieldCategory[] = ['General', 'Service', 'Financial', 'Parties', 'Audit'];

interface SalesLineRow {
  key: string;
  bookingId: string;
  booking: Booking;
  dateIso: string;         // YYYY-MM-DD (Kuwait)
  dateDisplay: string;     // MM/DD/YYYY
  document: string;        // Booking # / Invoice #
  client: string;          // Customer name
  branchName: string;      // Normalized branch name
  itemCategory: ItemCategoryKey;
  itemLabel: 'Spa' | 'Voucher' | 'Course';
  paymentType: PaymentTypeKey;
  therapists: string;          // Joined therapist names (for search / CSV)
  therapistList: string[];     // Individual full therapist names (one per line in UI)
  description: string;         // Joined description (for search / CSV)
  descriptionLines: string[];  // Individual lines (one service per line + add-ons + extra minutes)
  qty: number;
  durationMinutes?: number;
  cost: number;
  disc: number;
  profitPct: number;
  total: number;
  currency: string;
}

interface ReportFilters {
  categories: ItemCategoryKey[];   // [] = all; subset = filter to selected
  paymentTypes: PaymentTypeKey[];  // [] = all; subset = filter to selected
  branches: string[];              // [] = all; subset = filter to selected branch names
}

const EMPTY_FILTERS: ReportFilters = {
  categories: [],
  paymentTypes: [],
  branches: [],
};

const TZ = 'Asia/Kuwait';

// ── Helpers ────────────────────────────────────────────────────────────────────

const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? 0));
  return isNaN(n) ? 0 : n;
};

const fmtAmt = (n: number): string => n.toFixed(3);
const fmtQty = (n: number): string => n.toFixed(2);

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

/** Formats YYYY-MM-DD as "MM/DD/YYYY" */
const fmtSlashDate = (iso: string): string => {
  if (!iso || iso.length < 10) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${m}/${d}/${y}`;
};

/** Formats YYYY-MM-DD as "1 October 2026" (matches Start/End header in old report) */
const fmtLongDate = (iso: string): string => {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00Z');
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
};

/** Formats current Kuwait timestamp as "MM/DD/YYYY HH:mm" */
const fmtGeneratedAt = (date: Date): string => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('month')}/${get('day')}/${get('year')} ${get('hour')}:${get('minute')}`;
};

function classifyBooking(b: Booking): { itemCategory: ItemCategoryKey; itemLabel: 'Spa' | 'Voucher' | 'Course'; paymentType: PaymentTypeKey } {
  const raw = (b.raw ?? {}) as Record<string, any>;
  const provider = String(b.payment_provider || b.payment_gateway || '').toLowerCase().trim();
  const method = String(b.payment_method || '').toLowerCase().trim();
  const payTypeRaw = String(raw.payment_type || '').toLowerCase().trim();

  const isCourse =
    Boolean(b.course_data) ||
    Boolean(raw.course_subscription_id) ||
    provider === 'course' ||
    method === 'course';

  const isVoucher =
    provider === 'gift_voucher' ||
    method === 'gift_voucher' ||
    payTypeRaw === 'gift_voucher' ||
    Boolean(raw.voucher_id) ||
    Boolean(raw.gift_voucher_id) ||
    Boolean(raw.redeemed_from_voucher_id);

  const paymentType: PaymentTypeKey = isVoucher ? 'gift_voucher' : 'service';

  if (isCourse) {
    return { itemCategory: 'course', itemLabel: 'Course', paymentType };
  }
  if (isVoucher) {
    return { itemCategory: 'voucher', itemLabel: 'Voucher', paymentType: 'gift_voucher' };
  }
  return { itemCategory: 'spa', itemLabel: 'Spa', paymentType };
}

function extractTherapistList(b: Booking, raw: Record<string, any>): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  const toFirstName = (val: unknown): string => {
    const s = String(val ?? '').trim();
    if (!s) return '';
    return s.split(/\s+/)[0] || '';
  };
  const push = (val: unknown) => {
    const first = toFirstName(val);
    if (!first) return;
    const key = first.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    names.push(first);
  };
  const pushObj = (obj: any) => {
    if (!obj || typeof obj !== 'object') return;
    const candidate =
      obj.first_name ||
      obj.full_name ||
      obj.name ||
      obj.therapist_name;
    push(candidate);
  };

  // 1. Therapist completion ledger (authoritative for completed bookings)
  if (Array.isArray(raw.completed_therapist_services)) {
    for (const item of raw.completed_therapist_services) {
      push(item?.therapist_name);
      pushObj(item?.therapist_data);
    }
  }

  // 2. Sessions (primary, secondary, tertiary therapists)
  const sessions = Array.isArray(raw.sessions) ? raw.sessions : [];
  for (const sess of sessions) {
    push(sess?.therapist_name);
    pushObj(sess?.therapist_data);
    push(sess?.secondary_therapist_name);
    pushObj(sess?.secondary_therapist_data);
    push(sess?.tertiary_therapist_name);
    pushObj(sess?.tertiary_therapist_data);
  }

  // 3. Top-level booking therapist fields
  push(b.therapist_name);
  push(raw.therapist_name);
  pushObj(raw.therapist_data);
  push(raw.secondary_therapist_name);
  pushObj(raw.secondary_therapist_data);
  push(raw.tertiary_therapist_name);
  pushObj(raw.tertiary_therapist_data);

  return names;
}

function buildBookingDescriptionLines(b: Booking, raw: Record<string, any>, itemCategory: ItemCategoryKey): string[] {
  const sessions = Array.isArray(raw.sessions) ? raw.sessions : [];
  const rawSvcs = Array.isArray(raw.services) && raw.services.length > 0
    ? raw.services
    : Array.isArray(b.services) && b.services.length > 0
    ? b.services
    : [];

  // 1. Check if this booking is a packaged service
  const firstSessSvc = sessions[0]?.services?.[0];
  const firstSvc = rawSvcs[0];
  const isPackage = Boolean(
    raw.voucher_data?.is_package ||
    raw.service_data?.is_packaged_services ||
    raw.service_data?.is_packaged ||
    firstSvc?.package_id ||
    firstSvc?.package_name ||
    firstSvc?.service_data?.is_packaged_services ||
    firstSvc?.service_data?.package_name ||
    firstSessSvc?.package_id ||
    firstSessSvc?.package_name ||
    firstSessSvc?.service_data?.is_packaged_services ||
    firstSessSvc?.service_data?.package_name
  );
  const packageName = String(
    raw.package_name ||
    raw.voucher_data?.package_name ||
    firstSvc?.package_name ||
    firstSvc?.service_data?.package_name ||
    firstSessSvc?.package_name ||
    firstSessSvc?.service_data?.package_name ||
    raw.service_data?.package_name ||
    (isPackage ? (raw.service_data?.name || b.service_name || '') : '')
  ).trim();

  // Compute total extra minutes across booking / sessions
  const sessExtraMins = sessions.reduce((sum: number, s: any) => sum + (Number(s?.extra_minutes ?? 0) || 0), 0);
  const topExtraMins = Number(raw.extra_minutes ?? b.extra_minutes ?? 0) || 0;
  const totalExtraMins = sessExtraMins > 0 ? sessExtraMins : topExtraMins;

  if (isPackage && packageName) {
    const lines = [packageName];
    if (totalExtraMins > 0) lines.push(`+ Extra Time (+${totalExtraMins}m)`);
    return lines;
  }

  // 2. Collect all service names (each service on its own row)
  const svcNames: string[] = [];
  const seenSvcs = new Set<string>();
  const pushSvc = (val: unknown) => {
    const s = String(val ?? '').trim();
    if (!s) return;
    const k = s.toLowerCase();
    if (seenSvcs.has(k)) return;
    seenSvcs.add(k);
    svcNames.push(s);
  };
  for (const sess of sessions) {
    if (Array.isArray(sess?.services) && sess.services.length > 0) {
      for (const sv of sess.services) {
        pushSvc(sv?.service_data?.name || sv?.service_name || sv?.name);
      }
    } else if (sess?.service_name) {
      pushSvc(sess.service_name);
    }
  }
  for (const sv of rawSvcs) {
    pushSvc(sv?.service_data?.name || sv?.service_name || sv?.name);
  }
  if (svcNames.length === 0) {
    pushSvc(raw.service_data?.name || b.service_name || 'Spa Service');
  }

  // 3. Collect all add-on names (from sessions + top-level addons)
  const addonNames: string[] = [];
  const seenAddons = new Set<string>();
  const pushAddon = (a: any) => {
    const name = String(a?.name ?? a?.addon_name ?? '').trim();
    if (!name) return;
    const k = String(a?.id ?? a?.addon_id ?? name).trim().toLowerCase();
    if (seenAddons.has(k)) return;
    seenAddons.add(k);
    addonNames.push(name);
  };
  for (const sess of sessions) {
    if (Array.isArray(sess?.addons)) {
      for (const a of sess.addons) pushAddon(a);
    }
  }
  if (Array.isArray(raw.addons)) {
    for (const a of raw.addons) pushAddon(a);
  }

  const courseName = String((b.course_data as any)?.course_name || (b.course_data as any)?.name || '').trim();
  const lines: string[] =
    itemCategory === 'course' && courseName
      ? svcNames.map((n, idx) => (idx === 0 ? `${courseName} — ${n}` : n))
      : [...svcNames];

  if (addonNames.length > 0) {
    lines.push(`+ Add-ons: ${addonNames.join(', ')}`);
  }
  if (totalExtraMins > 0) {
    lines.push(`+ Extra Time (+${totalExtraMins}m)`);
  }
  return lines;
}

function toTherapistFirstName(val: unknown): string {
  const s = String(val ?? '').trim();
  if (!s || s === '—') return '';
  return s.split(/\s+/)[0] || '';
}

function extractObjTherapistFirstName(obj: any): string {
  if (!obj || typeof obj !== 'object') return '';
  return toTherapistFirstName(
    obj.first_name || obj.full_name || obj.name || obj.therapist_name,
  );
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function expandCompletedBookings(bookings: Booking[]): SalesLineRow[] {
  const rows: SalesLineRow[] = [];

  for (const b of bookings) {
    if (String(b.status ?? '').toLowerCase().trim() !== 'completed') continue;
    const payStatus = String(b.payment_status ?? (b.raw as Record<string, any> | undefined)?.payment_status ?? '').toLowerCase().trim();
    if (payStatus !== 'success') continue;

    const raw = (b.raw ?? {}) as Record<string, any>;
    const dIso = dateKey(b.appointment_start || b.created_at);
    const dateDisplay = fmtSlashDate(dIso);
    const docNo = String(b.booking_number || b.payment_number || b.id.slice(0, 8));
    const client = String(b.customer_name || 'Guest').trim();
    const branchName = normalizeBranchName(b.branch_name || 'Other Branch') || 'Other Branch';
    const currency = b.currency || 'KWD';

    const sessionsArr: any[] = Array.isArray(raw.sessions) ? raw.sessions : [];
    const rawSvcs: any[] = Array.isArray(raw.services) && raw.services.length > 0
      ? raw.services
      : Array.isArray(b.services) && b.services.length > 0
      ? b.services
      : [];
    const firstSessSvc = sessionsArr[0]?.services?.[0];
    const firstSvc = rawSvcs[0];
    const isPackage = Boolean(
      raw.voucher_data?.is_package ||
      raw.service_data?.is_packaged_services ||
      raw.service_data?.is_packaged ||
      firstSvc?.package_id ||
      firstSvc?.package_name ||
      firstSvc?.service_data?.is_packaged_services ||
      firstSvc?.service_data?.package_name ||
      firstSessSvc?.package_id ||
      firstSessSvc?.package_name ||
      firstSessSvc?.service_data?.is_packaged_services ||
      firstSessSvc?.service_data?.package_name,
    );
    const packageName = String(
      raw.package_name ||
      raw.voucher_data?.package_name ||
      firstSvc?.package_name ||
      firstSvc?.service_data?.package_name ||
      firstSessSvc?.package_name ||
      firstSessSvc?.service_data?.package_name ||
      raw.service_data?.package_name ||
      (isPackage ? (raw.service_data?.name || b.service_name || '') : ''),
    ).trim();

    const bookingDisc = num(
      b.discount ||
      raw.discount ||
      raw.pricing_details?.discount ||
      raw.pricing_details?.discount_amount ||
      0,
    );
    const rawTotal = num(b.total_amount || b.total_price || b.service_price);
    const pkgBasePrice = num(
      firstSessSvc?.package_price ??
      firstSvc?.package_price ??
      raw.voucher_data?.package_price ??
      raw.service_data?.package_price ??
      raw.package_price ??
      raw.base_price ??
      raw.arrangement_price,
    );
    const origAddons = num(raw.addon_price ?? raw.pricing?.addon_price ?? b.addon_price);
    const sessExtraSum = sessionsArr.reduce(
      (sum: number, s: any) => sum + num(s?.price_for_extra_minutes ?? s?.extra_price ?? 0),
      0,
    );
    const origExtra = num(
      raw.price_for_extra_minutes ??
      raw.pricing?.price_for_extra_minutes ??
      raw.extra_price ??
      (b as any).price_for_extra_minutes ??
      sessExtraSum,
    );
    const bookingTotal =
      isPackage &&
      pkgBasePrice > 0 &&
      origAddons > 0 &&
      origExtra === 0 &&
      rawTotal >= pkgBasePrice + origAddons - bookingDisc - 0.01
        ? Math.max(0, pkgBasePrice - bookingDisc)
        : rawTotal;

    const origArr = num(raw.arrangement_price ?? raw.pricing?.arrangement_price ?? b.service_price);
    const origPartsSum = isPackage ? (pkgBasePrice > 0 ? pkgBasePrice : origArr) + origExtra : origArr + origAddons + origExtra;
    const expectedCost = bookingTotal + bookingDisc;
    const bookingCost = Math.max(origPartsSum, expectedCost);

    const { itemCategory, itemLabel, paymentType } = classifyBooking(b);
    const courseName = String((b.course_data as any)?.course_name || (b.course_data as any)?.name || '').trim();

    type SplitPiece = {
      keySuffix: string;
      therapistName: string;
      descriptionLines: string[];
      total: number;
      durationMinutes?: number;
    };
    type SubItem = {
      label: string;
      weight: number;
      durationMinutes?: number;
    };
    const pieces: SplitPiece[] = [];

    // Build booking-wide catalog price maps (services & add-ons) for exact proportional splitting
    const resolveSvcCatalogPrice = (sv: any): number => {
      const sd = sv?.service_data ?? {};
      const pkgCarrier = num(sv?.package_price) || pkgBasePrice || bookingTotal;
      const sdBase = num(sd?.base_price ?? sd?.price ?? sv?.original_base_price);
      if (sdBase > 0 && (!isPackage || pkgCarrier <= 0 || Math.abs(sdBase - pkgCarrier) > 0.005)) {
        return sdBase;
      }
      const arrPrices: any[] = Array.isArray(sd?.arrangement_prices) ? sd.arrangement_prices : [];
      const nonCouple = arrPrices
        .filter((ap) => num(ap?.price) > 0 && String(ap?.arrangement_type ?? '').toLowerCase() !== 'couple_room')
        .map((ap) => num(ap?.price));
      const allPos = arrPrices.filter((ap) => num(ap?.price) > 0).map((ap) => num(ap?.price));
      if (nonCouple.length > 0) return Math.min(...nonCouple);
      if (allPos.length > 0) return Math.min(...allPos);
      const rawSvPrice = num(sv?.discounted_price ?? sv?.total_price ?? sv?.base_price ?? sv?.price);
      if (sdBase > 0) return sdBase;
      return rawSvPrice;
    };

    const serviceCatMap = new Map<string, number>();
    const addonCatMap = new Map<string, number>();
    const registerCatalogFromSvc = (sv: any) => {
      if (!sv || typeof sv !== 'object') return;
      const cp = resolveSvcCatalogPrice(sv);
      if (cp > 0) {
        const sid = String(sv?.service_id ?? sv?.id ?? sv?.service_data?.id ?? '').trim().toLowerCase();
        const sname = String(sv?.service_data?.name ?? sv?.service_name ?? sv?.name ?? '').trim().toLowerCase();
        if (sid && !serviceCatMap.has(sid)) serviceCatMap.set(sid, cp);
        if (sname && !serviceCatMap.has(sname)) serviceCatMap.set(sname, cp);
      }
      const caList: any[] = Array.isArray(sv?.service_data?.addons) ? sv.service_data.addons : [];
      for (const ca of caList) {
        const ap = num(ca?.price ?? ca?.base_price);
        if (ap <= 0) continue;
        const aid = String(ca?.id ?? ca?.addon_id ?? '').trim().toLowerCase();
        const aname = String(ca?.name ?? ca?.addon_name ?? '').trim().toLowerCase();
        if (aid && !addonCatMap.has(aid)) addonCatMap.set(aid, ap);
        if (aname && !addonCatMap.has(aname)) addonCatMap.set(aname, ap);
      }
    };

    for (const s of sessionsArr) {
      const sList: any[] = Array.isArray(s?.services) ? s.services : [];
      for (const sv of sList) registerCatalogFromSvc(sv);
      const sAdList: any[] = Array.isArray(s?.addons) ? s.addons : [];
      for (const a of sAdList) {
        const ap = num(a?.original_price ?? a?.price ?? a?.base_price);
        if (ap <= 0) continue;
        const aid = String(a?.addon_id ?? a?.id ?? '').trim().toLowerCase();
        const aname = String(a?.name ?? a?.addon_name ?? '').trim().toLowerCase();
        if (aid && !addonCatMap.has(aid)) addonCatMap.set(aid, ap);
        if (aname && !addonCatMap.has(aname)) addonCatMap.set(aname, ap);
      }
    }
    for (const sv of rawSvcs) registerCatalogFromSvc(sv);
    if (raw.service_data) registerCatalogFromSvc({ service_data: raw.service_data });

    const emitSubItemPieces = (
      keyPrefix: string,
      therapistName: string,
      poolTotal: number,
      subItems: SubItem[],
      fallbackDuration?: number,
    ) => {
      const target = round3(Math.max(0, poolTotal));
      if (subItems.length === 0) {
        pieces.push({
          keySuffix: `${keyPrefix}-i0`,
          therapistName,
          descriptionLines: [String(b.service_name || 'Spa Service').trim()],
          total: target,
          durationMinutes: fallbackDuration,
        });
        return;
      }
      if (subItems.length === 1) {
        pieces.push({
          keySuffix: `${keyPrefix}-i0`,
          therapistName,
          descriptionLines: [subItems[0].label],
          total: target,
          durationMinutes: subItems[0].durationMinutes ?? fallbackDuration,
        });
        return;
      }
      const wSum = subItems.reduce((acc, it) => acc + (it.weight > 0 ? it.weight : 0), 0);
      let remaining = target;
      subItems.forEach((it, idx) => {
        const isLast = idx === subItems.length - 1;
        const share = isLast
          ? round3(Math.max(0, remaining))
          : round3(wSum > 0 ? target * ((it.weight > 0 ? it.weight : 0) / wSum) : target / subItems.length);
        remaining = round3(remaining - share);
        pieces.push({
          keySuffix: `${keyPrefix}-i${idx}`,
          therapistName,
          descriptionLines: [it.label],
          total: share,
          durationMinutes: it.durationMinutes,
        });
      });
    };

    // 1. Prefer authoritative persisted completion ledger (1 entry per session × therapist),
    //    then split each entry into individual line items for every service, add-on, and extra minutes
    const persistedLedger: any[] = Array.isArray(raw.completed_therapist_services)
      ? raw.completed_therapist_services
      : [];

    if (persistedLedger.length > 0) {
      const ledgerSum = persistedLedger.reduce((acc, e) => acc + num(e?.total_price), 0);
      const ledgerScale =
        isPackage && bookingTotal > 0 && ledgerSum > bookingTotal + 0.01
          ? bookingTotal / ledgerSum
          : 1;

      persistedLedger.forEach((entry, idx) => {
        const thFirst =
          toTherapistFirstName(entry?.therapist_name) ||
          extractObjTherapistFirstName(entry?.therapist_data) ||
          '—';
        const entrySvcs: any[] = Array.isArray(entry?.services) ? entry.services : [];
        const entryAddons: any[] = Array.isArray(entry?.addons) ? entry.addons : [];
        const extraMins = Number(entry?.extra_minutes ?? 0) || 0;
        const extraPrice = num(entry?.extra_minutes_price);
        const isEntryPkg = Boolean(entry?.is_package || isPackage);
        const entryTotal = round3(num(entry?.total_price) * ledgerScale);

        const subItems: SubItem[] = [];
        const baseSvcNames: string[] = [];

        if (entrySvcs.length > 0) {
          for (const sv of entrySvcs) {
            const svName = String(sv?.name || '').trim() || String(b.service_name || 'Spa Service').trim();
            baseSvcNames.push(svName);
            const svId = String(sv?.service_id ?? sv?.id ?? '').trim().toLowerCase();
            const catPrice = serviceCatMap.get(svId) ?? serviceCatMap.get(svName.toLowerCase()) ?? 0;
            const explicitPrice = num(sv?.price);
            const weight = isEntryPkg
              ? (catPrice > 0 ? catPrice : explicitPrice)
              : (explicitPrice > 0 ? explicitPrice : catPrice);
            const label =
              itemCategory === 'course' && courseName
                ? `${courseName} — ${svName}`
                : svName;
            subItems.push({
              label,
              weight,
              durationMinutes: Number(sv?.duration_minutes ?? 0) || undefined,
            });
          }
        } else {
          const fallbackName = String(entry?.package_name || packageName || b.service_name || 'Spa Service').trim();
          baseSvcNames.push(fallbackName);
          subItems.push({
            label: fallbackName,
            weight: num(entry?.services_price) || entryTotal,
            durationMinutes: Number(entry?.duration_minutes ?? 0) || undefined,
          });
        }

        const baseSvcContext = baseSvcNames.filter(Boolean).join(' + ');

        for (const a of entryAddons) {
          const adName = String(a?.name || a?.addon_name || '').trim();
          if (!adName) continue;
          const adId = String(a?.addon_id ?? a?.id ?? '').trim().toLowerCase();
          const explicitPrice = num(a?.price);
          const catPrice = addonCatMap.get(adId) ?? addonCatMap.get(adName.toLowerCase()) ?? 0;
          const weight = explicitPrice > 0 ? explicitPrice : catPrice;
          subItems.push({
            label: baseSvcContext ? `${adName} (Add-on) - ${baseSvcContext}` : `${adName} (Add-on)`,
            weight,
            durationMinutes: Number(a?.duration_minutes ?? 0) || undefined,
          });
        }

        if (extraMins > 0 || extraPrice > 0) {
          const exBase = extraMins > 0 ? `Extra Minutes (+${extraMins}m)` : 'Extra Minutes';
          subItems.push({
            label: baseSvcContext ? `${exBase} - ${baseSvcContext}` : exBase,
            weight: extraPrice > 0 ? extraPrice : extraMins,
            durationMinutes: extraMins > 0 ? extraMins : undefined,
          });
        }

        emitSubItemPieces(
          `ledger-${idx}`,
          thFirst,
          entryTotal,
          subItems,
          Number(entry?.duration_minutes ?? 0) || undefined,
        );
      });
    } else if (sessionsArr.length > 0) {
      // 2. Fallback: expand per session × per unique therapist × per service / add-on / extra minutes
      const singleSess = sessionsArr.length === 1;
      const bkAddons: any[] = Array.isArray(raw.addons) ? raw.addons : [];
      const bkExtraMins = Number(raw.extra_minutes ?? b.extra_minutes ?? 0) || 0;
      const sessFallbackShare = bookingTotal / sessionsArr.length;

      const rawPools = sessionsArr.map((sess: any) => {
        const sSvcs: any[] = Array.isArray(sess?.services) ? sess.services : [];
        const svSum = sSvcs.reduce(
          (acc, sv) => acc + num(sv?.discounted_price ?? sv?.total_price ?? sv?.price ?? sv?.base_price ?? sv?.service_data?.price ?? sv?.service_data?.base_price),
          0,
        );
        const catSum = sSvcs.reduce((acc, sv) => acc + resolveSvcCatalogPrice(sv), 0) +
          (Array.isArray(sess?.addons) ? sess.addons : []).reduce((acc: number, a: any) => {
            let ap = num(a?.original_price ?? a?.price ?? a?.base_price);
            if (ap <= 0) {
              const aid = String(a?.addon_id ?? a?.id ?? '').trim().toLowerCase();
              const aname = String(a?.name ?? a?.addon_name ?? '').trim().toLowerCase();
              ap = addonCatMap.get(aid) ?? addonCatMap.get(aname) ?? 0;
            }
            return acc + ap;
          }, 0);
        const sAddons: any[] = Array.isArray(sess?.addons) && sess.addons.length > 0
          ? sess.addons
          : (singleSess ? bkAddons : []);
        let adSum = isPackage
          ? 0
          : sAddons.reduce((acc, a) => acc + num(a?.discounted_price ?? a?.price ?? a?.base_price), 0);
        if (!isPackage && adSum <= 0) {
          adSum = num(sess?.addons_price ?? (singleSess ? origAddons : 0));
        }
        let exSum = num(sess?.discounted_extra_price ?? sess?.price_for_extra_minutes ?? sess?.extra_price);
        if (exSum <= 0 && singleSess && origExtra > 0) exSum = origExtra;

        const computed = svSum + adSum + exSum;
        const sTotal = num(sess?.discounted_total_price ?? sess?.total_amount ?? sess?.session_price ?? sess?.price);
        if (isPackage) {
          if (catSum > 0) return catSum + exSum;
          return svSum > 0 ? svSum + exSum : (sTotal > 0 ? sTotal : sessFallbackShare);
        }
        if (computed > 0) return Math.max(computed, sTotal);
        return sTotal > 0 ? sTotal : sessFallbackShare;
      });
      const sumRawPools = rawPools.reduce((a, c) => a + c, 0);
      const scaleFactor = bookingTotal > 0 && sumRawPools > 0 ? bookingTotal / sumRawPools : 1;

      sessionsArr.forEach((sess: any, sIdx: number) => {
        const thList: string[] = [];
        const seenTh = new Set<string>();
        const pushTh = (name: string) => {
          if (!name) return;
          const k = name.toLowerCase();
          if (seenTh.has(k)) return;
          seenTh.add(k);
          thList.push(name);
        };
        pushTh(toTherapistFirstName(sess?.therapist_name) || extractObjTherapistFirstName(sess?.therapist_data));
        pushTh(toTherapistFirstName(sess?.secondary_therapist_name) || extractObjTherapistFirstName(sess?.secondary_therapist_data));
        pushTh(toTherapistFirstName(sess?.tertiary_therapist_name) || extractObjTherapistFirstName(sess?.tertiary_therapist_data));
        if (singleSess) {
          pushTh(toTherapistFirstName(b.therapist_name) || extractObjTherapistFirstName(raw.therapist_data));
          pushTh(toTherapistFirstName(raw.secondary_therapist_name) || extractObjTherapistFirstName(raw.secondary_therapist_data));
          pushTh(toTherapistFirstName(raw.tertiary_therapist_name) || extractObjTherapistFirstName(raw.tertiary_therapist_data));
        }
        if (thList.length === 0) thList.push('—');

        const sSvcs: any[] = Array.isArray(sess?.services) ? sess.services : [];
        const sAddons: any[] = Array.isArray(sess?.addons) && sess.addons.length > 0
          ? sess.addons
          : (singleSess ? bkAddons : []);
        const sExtraMins = Number(sess?.extra_minutes ?? (singleSess ? bkExtraMins : 0)) || 0;
        const sExtraPrice = num(sess?.discounted_extra_price ?? sess?.price_for_extra_minutes ?? sess?.extra_price ?? (singleSess ? origExtra : 0));

        const subItems: SubItem[] = [];
        const baseSvcNames: string[] = [];
        if (sSvcs.length > 0) {
          for (const sv of sSvcs) {
            const svName = String(sv?.service_data?.name || sv?.service_name || sv?.name || '').trim() || String(b.service_name || 'Spa Service').trim();
            baseSvcNames.push(svName);
            const catPrice = resolveSvcCatalogPrice(sv);
            const explicitPrice = num(sv?.discounted_price ?? sv?.total_price ?? sv?.price ?? sv?.base_price);
            const weight = isPackage
              ? (catPrice > 0 ? catPrice : explicitPrice)
              : (explicitPrice > 0 ? explicitPrice : catPrice);
            const label =
              itemCategory === 'course' && courseName
                ? `${courseName} — ${svName}`
                : svName;
            subItems.push({
              label,
              weight,
              durationMinutes: Number(sv?.duration_minutes ?? sv?.duration ?? sv?.service_data?.duration_minutes ?? 0) || undefined,
            });
          }
        } else {
          const fallbackName = String(sess?.service_name || b.service_name || 'Spa Service').trim();
          baseSvcNames.push(fallbackName);
          subItems.push({
            label: fallbackName,
            weight: 1,
            durationMinutes: Number(sess?.total_session_duration ?? sess?.duration_minutes ?? 0) || undefined,
          });
        }

        const baseSvcContext = baseSvcNames.filter(Boolean).join(' + ');

        for (const a of sAddons) {
          const adName = String(a?.name || a?.addon_name || '').trim();
          if (!adName) continue;
          const adId = String(a?.addon_id ?? a?.id ?? '').trim().toLowerCase();
          const explicitPrice = num(a?.discounted_price ?? a?.price ?? a?.base_price);
          const catPrice = addonCatMap.get(adId) ?? addonCatMap.get(adName.toLowerCase()) ?? 0;
          const weight = isPackage
            ? (catPrice > 0 ? catPrice : explicitPrice)
            : (explicitPrice > 0 ? explicitPrice : catPrice);
          subItems.push({
            label: baseSvcContext ? `${adName} (Add-on) - ${baseSvcContext}` : `${adName} (Add-on)`,
            weight,
            durationMinutes: Number(a?.duration_minutes ?? 0) || undefined,
          });
        }

        if (sExtraMins > 0 || sExtraPrice > 0) {
          const exBase = sExtraMins > 0 ? `Extra Minutes (+${sExtraMins}m)` : 'Extra Minutes';
          subItems.push({
            label: baseSvcContext ? `${exBase} - ${baseSvcContext}` : exBase,
            weight: sExtraPrice > 0 ? sExtraPrice : sExtraMins,
            durationMinutes: sExtraMins > 0 ? sExtraMins : undefined,
          });
        }

        const sessPool = rawPools[sIdx] * scaleFactor;
        const perTh = round3(sessPool / thList.length);
        const sDur = Number(sess?.total_session_duration ?? sess?.duration_minutes ?? 0) || undefined;

        thList.forEach((thName, tIdx) => {
          emitSubItemPieces(`s${sIdx}-t${tIdx}`, thName, perTh, subItems, sDur);
        });
      });
    } else {
      // 3. No sessions array: split per therapist × per service / add-on / extra minutes
      const therapistList = extractTherapistList(b, raw);
      const thList = therapistList.length > 0 ? therapistList : ['—'];
      const bkAddons: any[] = Array.isArray(raw.addons) ? raw.addons : [];
      const bkExtraMins = Number(raw.extra_minutes ?? b.extra_minutes ?? 0) || 0;

      const subItems: SubItem[] = [];
      const baseSvcNames: string[] = [];
      if (rawSvcs.length > 0) {
        for (const sv of rawSvcs) {
          const svName = String(sv?.service_data?.name || sv?.service_name || sv?.name || '').trim() || String(b.service_name || 'Spa Service').trim();
          baseSvcNames.push(svName);
          const catPrice = resolveSvcCatalogPrice(sv);
          const explicitPrice = num(sv?.discounted_price ?? sv?.total_price ?? sv?.price ?? sv?.base_price);
          const weight = isPackage ? (catPrice > 0 ? catPrice : explicitPrice) : (explicitPrice > 0 ? explicitPrice : catPrice);
          subItems.push({
            label: itemCategory === 'course' && courseName ? `${courseName} — ${svName}` : svName,
            weight,
            durationMinutes: Number(sv?.duration_minutes ?? sv?.duration ?? 0) || undefined,
          });
        }
      } else {
        const fallbackName = String(b.service_name || 'Spa Service').trim();
        baseSvcNames.push(fallbackName);
        subItems.push({
          label: fallbackName,
          weight: Math.max(0, origArr || bookingTotal),
          durationMinutes: Number(raw.total_duration ?? raw.duration_minutes ?? b.duration_minutes ?? 0) || undefined,
        });
      }
      const baseSvcContext = baseSvcNames.filter(Boolean).join(' + ');
      for (const a of bkAddons) {
        const adName = String(a?.name || a?.addon_name || '').trim();
        if (!adName) continue;
        const adId = String(a?.addon_id ?? a?.id ?? '').trim().toLowerCase();
        const explicitPrice = num(a?.discounted_price ?? a?.price ?? a?.base_price);
        const catPrice = addonCatMap.get(adId) ?? addonCatMap.get(adName.toLowerCase()) ?? 0;
        subItems.push({
          label: baseSvcContext ? `${adName} (Add-on) - ${baseSvcContext}` : `${adName} (Add-on)`,
          weight: isPackage ? (catPrice > 0 ? catPrice : explicitPrice) : (explicitPrice > 0 ? explicitPrice : catPrice),
          durationMinutes: Number(a?.duration_minutes ?? 0) || undefined,
        });
      }
      if (bkExtraMins > 0 || origExtra > 0) {
        const exBase = bkExtraMins > 0 ? `Extra Minutes (+${bkExtraMins}m)` : 'Extra Minutes';
        subItems.push({
          label: baseSvcContext ? `${exBase} - ${baseSvcContext}` : exBase,
          weight: origExtra > 0 ? origExtra : bkExtraMins,
          durationMinutes: bkExtraMins > 0 ? bkExtraMins : undefined,
        });
      }

      const perTh = round3(bookingTotal / thList.length);
      const bkDur = Number(raw.total_duration ?? raw.duration_minutes ?? b.duration_minutes ?? 0) || undefined;
      thList.forEach((thName, tIdx) => {
        emitSubItemPieces(`t${tIdx}`, thName, perTh, subItems, bkDur);
      });
    }

    // Reconcile rounding residual on piece totals so sum(piece.total) == bookingTotal
    if (pieces.length > 0 && bookingTotal > 0) {
      const sumPieces = pieces.reduce((acc, p) => acc + p.total, 0);
      const diff = round3(bookingTotal - sumPieces);
      if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.05) {
        pieces[0].total = round3(Math.max(0, pieces[0].total + diff));
      }
    }

    // Emit one SalesLineRow per piece with proportional discount & cost
    let remainingDisc = bookingDisc;
    let remainingCost = bookingCost;
    pieces.forEach((piece, idx) => {
      const isLast = idx === pieces.length - 1;
      const ratio = bookingTotal > 0 ? piece.total / bookingTotal : 1 / Math.max(1, pieces.length);
      const rowDisc = isLast ? round3(Math.max(0, remainingDisc)) : round3(bookingDisc * ratio);
      const rowCost = isLast ? round3(Math.max(piece.total, remainingCost)) : round3(Math.max(piece.total, piece.total + rowDisc));
      remainingDisc = round3(remainingDisc - rowDisc);
      remainingCost = round3(remainingCost - rowCost);

      const thArr = piece.therapistName && piece.therapistName !== '—' ? [piece.therapistName] : [];
      rows.push({
        key: `${b.id}-${piece.keySuffix}`,
        bookingId: b.id,
        booking: b,
        dateIso: dIso,
        dateDisplay,
        document: docNo,
        client,
        branchName,
        itemCategory,
        itemLabel,
        paymentType,
        therapists: thArr.length > 0 ? thArr.join(', ') : '—',
        therapistList: thArr,
        description: piece.descriptionLines.join(' '),
        descriptionLines: piece.descriptionLines,
        qty: 1,
        durationMinutes: piece.durationMinutes,
        cost: rowCost,
        disc: rowDisc,
        profitPct: 0,
        total: piece.total,
        currency,
      });
    });
  }

  // Sort by branch, then date ascending, then document ascending (just like the old ledger report)
  rows.sort((a, b) =>
    a.branchName.localeCompare(b.branchName) ||
    a.dateIso.localeCompare(b.dateIso) ||
    a.document.localeCompare(b.document),
  );

  return rows;
}

const CATEGORY_OPTIONS: { key: ItemCategoryKey; label: string }[] = [
  { key: 'spa',     label: 'Spa Services' },
  { key: 'voucher', label: 'Voucher' },
  { key: 'course',  label: 'Courses' },
];

const PAYMENT_TYPE_OPTIONS: { key: PaymentTypeKey; label: string }[] = [
  { key: 'service',      label: 'Service' },
  { key: 'gift_voucher', label: 'Gift Voucher' },
];

// ── Page ───────────────────────────────────────────────────────────────────────

export default function BookingSalesReportPage() {
  const token = useAppSelector((s) => s.auth.token);
  const today = todayKw();

  // Default to current date (today)
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [search, setSearch] = useState('');

  const [filters, setFilters] = useState<ReportFilters>(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState<ReportFilters>(EMPTY_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const [detailBookingId, setDetailBookingId] = useState<string | null>(null);

  // Selection & Report Export modal state
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportReportFormat>('xlsx');
  const [exportScope, setExportScope] = useState<'all' | 'selected'>('all');
  const [selectedFieldIds, setSelectedFieldIds] = useState<Set<string>>(
    () => new Set(BOOKING_SALES_REPORT_FIELDS.filter((f) => f.defaultSelected).map((f) => f.id)),
  );

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [branchOptions, setBranchOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<Date>(() => new Date());

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const startIso = fromDate && toDate ? (fromDate <= toDate ? fromDate : toDate) : fromDate || toDate || today;
  const endIso = fromDate && toDate ? (fromDate <= toDate ? toDate : fromDate) : toDate || fromDate || today;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Load branches
      const branchRes = await authedFetch('/api/v1/branches/?page_size=200').catch(() => null);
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
        setBranchOptions(names);
      }

      // Fetch all completed bookings across pages for the date range
      const all: Record<string, unknown>[] = [];
      for (let p = 1; p <= 40; p++) {
        const params = new URLSearchParams({
          page: String(p),
          page_size: '100',
          status: 'completed',
          payment_status: 'success',
          from_date: startIso,
          to_date: endIso,
        });
        const res = await authedFetch(`/api/v1/bookings?${params.toString()}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.detail ?? json?.message ?? `Failed to load completed bookings (${res.status})`);
        }
        const list: Record<string, unknown>[] = Array.isArray(json)
          ? json
          : (json?.data ?? json?.results ?? json?.items ?? []);
        all.push(...list);
        if (!Array.isArray(list) || list.length < 100) break;
      }

      setBookings(all.map((r) => normalise(r)));
      setGeneratedAt(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load booking sales report');
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, [startIso, endIso]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Close popups on Escape
  useEffect(() => {
    if (!filterOpen && !exportModalOpen) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (exportModalOpen) setExportModalOpen(false);
        else if (filterOpen) setFilterOpen(false);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [filterOpen, exportModalOpen]);

  // Expand completed bookings into ledger line items
  const allRows = useMemo(() => expandCompletedBookings(bookings), [bookings]);

  // Distinct branches (API + rows)
  const branchChoices = useMemo(() => {
    const set = new Set<string>(branchOptions);
    allRows.forEach((r) => {
      if (r.branchName) set.add(r.branchName);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [branchOptions, allRows]);

  // Apply filters & search
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const catSet = new Set<string>(filters.categories);
    const paySet = new Set<string>(filters.paymentTypes);
    const brSet = new Set(filters.branches.map((b) => b.toLowerCase()));

    return allRows.filter((r) => {
      if (r.dateIso && (r.dateIso < startIso || r.dateIso > endIso)) return false;
      if (catSet.size > 0 && !catSet.has(r.itemCategory)) return false;
      if (paySet.size > 0 && !paySet.has(r.paymentType)) return false;
      if (brSet.size > 0 && !brSet.has(r.branchName.toLowerCase())) return false;
      if (q) {
        const hay = `${r.document} ${r.client} ${r.therapists} ${r.itemLabel} ${r.description} ${r.branchName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, filters, search, startIso, endIso]);

  useEffect(() => {
    setPage(1);
  }, [filters, search, startIso, endIso, pageSize]);

  const uniqueBookingCount = useMemo(
    () => new Set(filteredRows.map((r) => r.bookingId)).size,
    [filteredRows],
  );

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  // Group paginated rows by branch (preserving order, matching old report)
  const groupedPage = useMemo(() => {
    const groups: Array<{ branch: string; rows: SalesLineRow[]; costSum: number; discSum: number; totalSum: number }> = [];
    const map = new Map<string, { branch: string; rows: SalesLineRow[]; costSum: number; discSum: number; totalSum: number }>();
    for (const r of paginatedRows) {
      let g = map.get(r.branchName);
      if (!g) {
        g = { branch: r.branchName, rows: [], costSum: 0, discSum: 0, totalSum: 0 };
        map.set(r.branchName, g);
        groups.push(g);
      }
      g.rows.push(r);
      g.costSum += r.cost;
      g.discSum += r.disc;
      g.totalSum += r.total;
    }
    return groups;
  }, [paginatedRows]);

  // Grand totals across all filtered rows
  const grandTotals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        acc.qty += r.qty;
        acc.cost += r.cost;
        acc.disc += r.disc;
        acc.total += r.total;
        return acc;
      },
      { qty: 0, cost: 0, disc: 0, total: 0 },
    );
  }, [filteredRows]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.categories.length > 0) n++;
    if (filters.paymentTypes.length > 0) n++;
    if (filters.branches.length > 0) n++;
    return n;
  }, [filters]);

  const toggleInDraft = <K extends keyof ReportFilters>(field: K, val: ReportFilters[K][number]) => {
    setDraftFilters((prev) => {
      const list = prev[field] as unknown[];
      const next = list.includes(val) ? list.filter((x) => x !== val) : [...list, val];
      return { ...prev, [field]: next };
    });
  };

  // ── Row Selection (Multiselect) ──
  const selectedFilteredRows = useMemo(
    () => filteredRows.filter((r) => selectedKeys.has(r.key)),
    [filteredRows, selectedKeys],
  );
  const pageKeys = useMemo(() => paginatedRows.map((r) => r.key), [paginatedRows]);
  const isAllPageSelected = pageKeys.length > 0 && pageKeys.every((k) => selectedKeys.has(k));
  const isSomePageSelected = pageKeys.some((k) => selectedKeys.has(k)) && !isAllPageSelected;

  const toggleRowSelection = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const togglePageSelection = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (isAllPageSelected) {
        pageKeys.forEach((k) => next.delete(k));
      } else {
        pageKeys.forEach((k) => next.add(k));
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedKeys(new Set(filteredRows.map((r) => r.key)));
  };

  const clearSelection = () => {
    setSelectedKeys(new Set());
  };

  const openExportModal = (scope?: 'all' | 'selected') => {
    const resolvedScope = scope ?? (selectedFilteredRows.length > 0 ? 'selected' : 'all');
    setExportScope(resolvedScope);
    setExportModalOpen(true);
  };

  const handleToggleField = (fieldId: string) => {
    setSelectedFieldIds((prev) => {
      const next = new Set(prev);
      if (next.has(fieldId)) next.delete(fieldId);
      else next.add(fieldId);
      return next;
    });
  };

  const handleToggleFieldCategory = (category: ReportFieldCategory) => {
    const catFieldIds = BOOKING_SALES_REPORT_FIELDS.filter((f) => f.category === category).map((f) => f.id);
    const allSelected = catFieldIds.every((id) => selectedFieldIds.has(id));
    setSelectedFieldIds((prev) => {
      const next = new Set(prev);
      catFieldIds.forEach((id) => {
        if (allSelected) next.delete(id);
        else next.add(id);
      });
      return next;
    });
  };

  const getRowFieldValue = (r: SalesLineRow, fieldId: string): string => {
    const b = r.booking;
    const raw = (b.raw ?? {}) as Record<string, any>;
    switch (fieldId) {
      case 'date': return r.dateDisplay;
      case 'document': return r.document;
      case 'branch_name': return r.branchName;
      case 'item_label': return r.itemLabel;
      case 'payment_type': return r.paymentType === 'gift_voucher' ? 'Gift Voucher' : 'Service';
      case 'booking_type': return String(raw.booking_type || b.booking_type || '—');
      case 'status': return String(b.status || 'completed');
      case 'description': return r.descriptionLines.join(' | ') || r.description;
      case 'therapists': return r.therapistList.length > 0 ? r.therapistList.join(', ') : '—';
      case 'qty': return fmtQty(r.qty);
      case 'duration': return String(r.durationMinutes ?? (Number(raw.total_duration ?? raw.duration_minutes ?? b.duration_minutes ?? 0) || 0));
      case 'cost': return fmtAmt(r.cost);
      case 'disc': return fmtAmt(r.disc);
      case 'discount_requested_by': return String(raw.discount_requested_by || raw.pricing_details?.discount_requested_by || raw.voucher_data?.discount_requested_by || '—');
      case 'profit_pct': return `${r.profitPct}%`;
      case 'total': return fmtAmt(r.total);
      case 'currency': return r.currency || 'KWD';
      case 'payment_provider': return String(b.payment_provider || b.payment_gateway || '—');
      case 'payment_method': return String(b.payment_method || '—');
      case 'payment_through': return String(raw.payment_through || b.payment_through || '—');
      case 'invoice_number': return String(raw.invoice_number || (b as any).invoice_number || raw.payment_data?.invoice_number || '—');
      case 'payment_number': return String(b.payment_number || raw.payment_number || raw.payment_data?.payment_number || '—');
      case 'client': return r.client;
      case 'client_phone': return String(b.customer_phone || raw.customer_data?.phone_number || raw.customer_phone || '—');
      case 'voucher_number': return String(raw.voucher_data?.voucher_number || raw.voucher_number || '—');
      case 'created_by': return String(raw.created_by_user_data?.name || raw.created_by_name || raw.created_by_user || '—');
      case 'completed_at': {
        const comp = raw.completed_at || b.appointment_end || b.appointment_start;
        return comp ? fmtSlashDate(dateKey(String(comp))) : '—';
      }
      default: return '—';
    }
  };

  // Generate XLSX / CSV Report
  const handleGenerateReport = () => {
    const activeFields = BOOKING_SALES_REPORT_FIELDS.filter((f) => selectedFieldIds.has(f.id));
    if (activeFields.length === 0) return;

    const targetRows =
      exportScope === 'selected' && selectedFilteredRows.length > 0
        ? selectedFilteredRows
        : filteredRows;
    if (targetRows.length === 0) return;

    const nowStr = new Date().toISOString().slice(0, 10);

    if (exportFormat === 'csv') {
      const esc = (v: unknown) => {
        const s = String(v ?? '');
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [
        activeFields.map((f) => esc(f.label)).join(','),
        ...targetRows.map((r) => activeFields.map((f) => esc(getRowFieldValue(r, f.id))).join(',')),
      ];
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `ushspa_booking_sales_report_${startIso}_to_${endIso}_${nowStr}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } else {
      const escXml = (s: string) =>
        s
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&apos;');

      const headerXml = activeFields
        .map((f) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escXml(f.label)}</Data></Cell>`)
        .join('');

      const rowsXml = targetRows
        .map((r) => {
          const cells = activeFields
            .map((f) => {
              const val = getRowFieldValue(r, f.id);
              const isNum = Boolean(f.numeric) && /^-?\d+(\.\d+)?$/.test(val);
              const type = isNum ? 'Number' : 'String';
              const style = isNum ? 'Number' : 'Data';
              return `<Cell ss:StyleID="${style}"><Data ss:Type="${type}">${escXml(val)}</Data></Cell>`;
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
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1F2937"/>
  </Style>
  <Style ss:ID="Header">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#111827"/>
   </Borders>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#1E293B" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="Data">
   <Alignment ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>
  <Style ss:ID="Number">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
   <NumberFormat ss:Format="#,##0.000"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Booking Sales Report">
  <Table>
   ${activeFields.map(() => '<Column ss:AutoFitWidth="1" ss:Width="135"/>').join('\n   ')}
   <Row ss:Height="24">${headerXml}</Row>
   ${rowsXml}
  </Table>
 </Worksheet>
</Workbook>`;

      const blob = new Blob([xmlContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `ushspa_booking_sales_report_${startIso}_to_${endIso}_${nowStr}.xls`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }

    setExportModalOpen(false);
  };

  // Last month preset
  const lastMonthRange = () => {
    const d = new Date(today + 'T00:00:00Z');
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - 1);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      from: `${y}-${String(m).padStart(2, '0')}-01`,
      to: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    };
  };

  return (
    <DashboardShell>
      {/* Print-only styling so printed output looks identical to the classic Sales sheet */}
      <style jsx global>{`
        @media print {
          aside, header, .no-print { display: none !important; }
          main { padding: 0 !important; margin: 0 !important; }
          .sales-sheet { border: none !important; box-shadow: none !important; padding: 0 !important; }
        }
      `}</style>

      {/* Top Page Header (hidden on print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title="Booking Sales Report"
          subtitle="Completed booking sales ledger grouped by branch with voucher, course, payment type, and branch filters"
        />
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openExportModal()}
            disabled={filteredRows.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 transition shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>
              {selectedFilteredRows.length > 0
                ? `Generate Report (${selectedFilteredRows.length})`
                : 'Generate Report'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => typeof window !== 'undefined' && window.print()}
            className="flex items-center gap-1.5 rounded-xl border border-border/60 bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted/60 transition shadow-xs cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            title="Refresh"
            className="grid h-9 w-9 place-items-center rounded-xl border border-border/60 bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60 transition cursor-pointer"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin text-primary')} />
          </button>
        </div>
      </div>

      {/* Controls Bar (hidden on print) */}
      <div className="no-print mt-5 rounded-2xl border border-border/60 bg-card p-3.5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Date Range + Quick Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-background px-2.5 py-1.5 text-xs">
              <CalendarDays className="h-3.5 w-3.5 text-primary shrink-0" />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="Start date"
                className="bg-transparent text-xs font-medium outline-none"
              />
              <span className="text-muted-foreground">→</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="End date"
                className="bg-transparent text-xs font-medium outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {[
                { label: 'Today', from: today, to: today },
                { label: 'Yesterday', from: addDays(today, -1), to: addDays(today, -1) },
                { label: 'Last 7d', from: addDays(today, -6), to: today },
                { label: 'This Month', from: `${today.slice(0, 7)}-01`, to: today },
                { label: 'Last Month', ...lastMonthRange() },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setFromDate(p.from);
                    setToDate(p.to);
                  }}
                  className={cn(
                    'rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer',
                    startIso === p.from && endIso === p.to
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border/60 bg-background text-muted-foreground hover:text-foreground hover:bg-muted/50',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search + Filters Popup Trigger */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search document, client, item…"
                className="h-9 w-full rounded-xl border border-border/70 bg-background pl-8 pr-8 text-xs outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setDraftFilters(filters);
                setFilterOpen(true);
              }}
              className={cn(
                'flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer shadow-xs',
                activeFilterCount > 0
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border/70 bg-background text-foreground hover:bg-muted/60',
              )}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-white/20 px-1.5 text-[10px] font-extrabold">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFilters(EMPTY_FILTERS);
                  setDraftFilters(EMPTY_FILTERS);
                }}
                className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Active Filter Chips */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/40">
            {filters.categories.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-semibold text-primary">
                Category: {filters.categories.map((c) => CATEGORY_OPTIONS.find((o) => o.key === c)?.label ?? c).join(', ')}
                <button onClick={() => setFilters((f) => ({ ...f, categories: [] }))}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {filters.paymentTypes.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-semibold text-primary">
                Payment Type: {filters.paymentTypes.map((p) => (p === 'gift_voucher' ? 'Gift Voucher' : 'Service')).join(', ')}
                <button onClick={() => setFilters((f) => ({ ...f, paymentTypes: [] }))}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {filters.branches.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-semibold text-primary">
                Branches: {filters.branches.join(', ')}
                <button onClick={() => setFilters((f) => ({ ...f, branches: [] }))}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Error Banner */}
      {error && (
        <div className="no-print mt-4 flex items-center gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => void loadData()} className="underline font-bold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Selection Action Bar (hidden on print) */}
      {selectedFilteredRows.length > 0 && (
        <div className="no-print mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-bold text-foreground">
              {selectedFilteredRows.length.toLocaleString()} selected
            </span>
            {selectedFilteredRows.length < filteredRows.length && (
              <button
                type="button"
                onClick={selectAllFiltered}
                className="font-semibold text-primary hover:underline cursor-pointer"
              >
                Select all {filteredRows.length.toLocaleString()} filtered
              </button>
            )}
            <button
              type="button"
              onClick={clearSelection}
              className="font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Clear selection
            </button>
          </div>
          <button
            type="button"
            onClick={() => openExportModal('selected')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export Selected ({selectedFilteredRows.length})</span>
          </button>
        </div>
      )}

      {/* ── Classic Paper Sales Ledger Sheet (matches old system screenshot) ── */}
      <div className="sales-sheet mt-5 rounded-2xl border border-border/60 bg-white text-[#1A1A1A] shadow-sm p-5 sm:p-8">
        {/* Report Title & Start/End Block */}
        <div className="mb-6">
          <h1 className="text-[28px] font-normal tracking-tight text-[#222222] leading-tight">
            Sales
          </h1>
          <div className="mt-4 grid grid-cols-[64px_1fr] gap-y-1 text-[13px]">
            <span className="text-[#777777]">Start</span>
            <span className="font-medium text-[#222222]">{fmtLongDate(startIso)}</span>
            <span className="text-[#777777]">End</span>
            <span className="font-medium text-[#222222]">{fmtLongDate(endIso)}</span>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="bg-[#F6F6F6] border-b-2 border-[#333333] text-[#222222] font-bold">
                <th className="no-print py-2 px-2.5 w-9 text-center">
                  <input
                    type="checkbox"
                    aria-label="Select all bookings on this page"
                    checked={isAllPageSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = isSomePageSelected;
                    }}
                    onChange={togglePageSelection}
                    disabled={paginatedRows.length === 0}
                    className="h-4 w-4 rounded border-[#CCCCCC] accent-primary cursor-pointer align-middle"
                  />
                </th>
                <th className="py-2 px-2.5 whitespace-nowrap">Date</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Document</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Client</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Staff / Therapists</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Item</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Description</th>
                <th className="py-2 px-2.5 whitespace-nowrap text-right">Qty</th>
                <th className="py-2 px-2.5 whitespace-nowrap text-right">Cost</th>
                <th className="py-2 px-2.5 whitespace-nowrap text-right">Disc</th>
                <th className="py-2 px-2.5 whitespace-nowrap text-right">Profit</th>
                <th className="py-2 px-2.5 whitespace-nowrap text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-16 text-center text-[#666666]">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-[#543C30]" />
                      <span>Loading completed booking sales…</span>
                    </div>
                  </td>
                </tr>
              ) : groupedPage.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-16 text-center text-[#777777]">
                    No completed bookings found for the selected date range and filters.
                  </td>
                </tr>
              ) : (
                groupedPage.map((group) => (
                  <React.Fragment key={group.branch}>
                    {/* Branch Section Header */}
                    <tr>
                      <td
                        colSpan={12}
                        className="pt-5 pb-2 px-2.5 text-[14px] font-bold text-[#1A1A1A]"
                      >
                        {group.branch}
                      </td>
                    </tr>

                    {/* Line Items */}
                    {group.rows.map((r) => {
                      const isRowSelected = selectedKeys.has(r.key);
                      return (
                      <tr
                        key={r.key}
                        className={cn(
                          'hover:bg-[#FAF7F5] transition-colors text-[#333333] align-top border-b border-[#F2F2F2]',
                          isRowSelected && 'bg-primary/5',
                        )}
                      >
                        <td
                          className="no-print py-2 px-2.5 w-9 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select booking ${r.document}`}
                            checked={isRowSelected}
                            onChange={() => toggleRowSelection(r.key)}
                            className="h-4 w-4 rounded border-[#CCCCCC] accent-primary cursor-pointer align-middle"
                          />
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap tabular-nums">{r.dateDisplay}</td>
                        <td className="py-2 px-2.5 whitespace-nowrap font-mono text-[12px]">
                          {r.bookingId ? (
                            <button
                              type="button"
                              onClick={() => setDetailBookingId(r.bookingId)}
                              className="font-mono text-[12px] font-semibold text-primary hover:underline cursor-pointer text-left print:text-[#333333] print:no-underline"
                              title="View booking details"
                            >
                              {r.document}
                            </button>
                          ) : (
                            r.document
                          )}
                        </td>
                        <td className="py-2 px-2.5 max-w-[155px] truncate" title={r.client}>
                          {r.client}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          {r.therapistList.length > 0 ? (
                            <div className="space-y-0.5 leading-snug">
                              {r.therapistList.map((name, tIdx) => (
                                <div key={`${r.key}-t-${tIdx}`}>{name}</div>
                              ))}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">{r.itemLabel}</td>
                        <td className="py-2 px-2.5 min-w-[220px]">
                          <div className="space-y-0.5 leading-snug">
                            {r.descriptionLines.map((line, dIdx) => {
                              const isMeta = line.startsWith('+ Add-ons:') || line.startsWith('+ Extra Time');
                              return (
                                <div
                                  key={`${r.key}-d-${dIdx}`}
                                  className={isMeta ? 'text-[11.5px] text-[#666666]' : 'font-medium text-[#222222]'}
                                >
                                  {line}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right whitespace-nowrap tabular-nums">
                          {fmtQty(r.qty)}
                        </td>
                        <td className="py-2 px-2.5 text-right whitespace-nowrap tabular-nums">
                          {fmtAmt(r.cost)}
                        </td>
                        <td
                          className={cn(
                            'py-2 px-2.5 text-right whitespace-nowrap tabular-nums',
                            r.disc > 0 && 'font-semibold text-emerald-700',
                          )}
                        >
                          {r.disc > 0 ? `-${fmtAmt(r.disc)}` : fmtAmt(0)}
                        </td>
                        <td className="py-2 px-2.5 text-right whitespace-nowrap tabular-nums">
                          {r.profitPct}%
                        </td>
                        <td className="py-2 px-2.5 text-right whitespace-nowrap tabular-nums font-medium text-[#111111]">
                          {fmtAmt(r.total)}
                        </td>
                      </tr>
                      );
                    })}

                    {/* Branch Subtotal */}
                    <tr className="border-t border-[#E5E5E5] bg-[#FAFAFA] text-[12px] font-semibold text-[#222222]">
                      <td colSpan={7} className="py-1.5 px-2.5 text-right text-[#555555]">
                        Subtotal — {group.branch} ({group.rows.length})
                      </td>
                      <td className="py-1.5 px-2.5 text-right tabular-nums">
                        {fmtQty(group.rows.length)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right tabular-nums">
                        {fmtAmt(group.costSum)}
                      </td>
                      <td className={cn('py-1.5 px-2.5 text-right tabular-nums', group.discSum > 0 && 'text-emerald-700')}>
                        {group.discSum > 0 ? `-${fmtAmt(group.discSum)}` : fmtAmt(0)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right tabular-nums">0%</td>
                      <td className="py-1.5 px-2.5 text-right tabular-nums font-bold">
                        {fmtAmt(group.totalSum)}
                      </td>
                    </tr>
                  </React.Fragment>
                ))
              )}
            </tbody>

            {/* Grand Total Footer */}
            {!loading && filteredRows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-[#333333] bg-[#F6F6F6] text-[13px] font-bold text-[#111111]">
                  <td colSpan={7} className="py-2.5 px-2.5">
                    Grand Total ({uniqueBookingCount.toLocaleString()} bookings · {filteredRows.length.toLocaleString()} line items)
                  </td>
                  <td className="py-2.5 px-2.5 text-right tabular-nums">
                    {fmtQty(grandTotals.qty)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right tabular-nums">
                    {fmtAmt(grandTotals.cost)}
                  </td>
                  <td className={cn('py-2.5 px-2.5 text-right tabular-nums', grandTotals.disc > 0 && 'text-emerald-700')}>
                    {grandTotals.disc > 0 ? `-${fmtAmt(grandTotals.disc)}` : fmtAmt(0)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right tabular-nums">0%</td>
                  <td className="py-2.5 px-2.5 text-right tabular-nums">
                    {fmtAmt(grandTotals.total)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Classic Bottom Bar: Generated Timestamp (left) + Page X/Y (right) */}
        <div className="mt-6 pt-3 border-t border-[#EAEAEA] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#555555]">
          <span className="tabular-nums">{fmtGeneratedAt(generatedAt)}</span>

          <div className="flex items-center gap-3">
            <div className="no-print flex items-center gap-2">
              <span>Rows/page:</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="rounded border border-[#D4D4D4] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#222222] outline-none"
              >
                {[25, 50, 100, 250].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="grid h-7 w-7 place-items-center rounded border border-[#D4D4D4] bg-white text-[#222222] hover:bg-[#F5F5F5] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="grid h-7 w-7 place-items-center rounded border border-[#D4D4D4] bg-white text-[#222222] hover:bg-[#F5F5F5] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="font-medium text-[#222222] tabular-nums">
              Page {page}/{totalPages}
            </span>
          </div>
        </div>
      </div>

      {/* ── Filters Popup Modal ── */}
      {filterOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setFilterOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Filter className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Filter Booking Sales Report</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Filter by voucher, courses, payment type, and branches
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* 1. Category (Voucher / Courses / Spa) */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 font-bold text-foreground uppercase tracking-wider text-[11px]">
                  <Layers className="h-3.5 w-3.5 text-primary" />
                  Booking Category (Voucher / Courses / Spa)
                </label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_OPTIONS.map((opt) => {
                    const checked = draftFilters.categories.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={cn(
                          'flex items-center gap-2 rounded-xl border px-3.5 py-2 cursor-pointer transition select-none',
                          checked
                            ? 'border-primary bg-primary/10 text-primary font-semibold'
                            : 'border-border/70 bg-background text-foreground hover:bg-muted/40',
                        )}
                      >
                        <span
                          className={cn(
                            'grid h-4 w-4 shrink-0 place-items-center rounded border transition',
                            checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background',
                          )}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={checked}
                          onChange={() => toggleInDraft('categories', opt.key)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* 2. Payment Type (gift_voucher, service) */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 font-bold text-foreground uppercase tracking-wider text-[11px]">
                  <CreditCard className="h-3.5 w-3.5 text-primary" />
                  Payment Type
                </label>
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_TYPE_OPTIONS.map((opt) => {
                    const checked = draftFilters.paymentTypes.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={cn(
                          'flex items-center gap-2 rounded-xl border px-3.5 py-2 cursor-pointer transition select-none',
                          checked
                            ? 'border-primary bg-primary/10 text-primary font-semibold'
                            : 'border-border/70 bg-background text-foreground hover:bg-muted/40',
                        )}
                      >
                        <span
                          className={cn(
                            'grid h-4 w-4 shrink-0 place-items-center rounded border transition',
                            checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background',
                          )}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={checked}
                          onChange={() => toggleInDraft('paymentTypes', opt.key)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* 3. Branches (Multi-Select) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 font-bold text-foreground uppercase tracking-wider text-[11px]">
                    <Building2 className="h-3.5 w-3.5 text-primary" />
                    Branches (Multiple Selection)
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setDraftFilters((d) => ({ ...d, branches: [...branchChoices] }))}
                      className="font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-muted-foreground">·</span>
                    <button
                      type="button"
                      onClick={() => setDraftFilters((d) => ({ ...d, branches: [] }))}
                      className="font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {branchChoices.map((br) => {
                    const checked = draftFilters.branches.includes(br);
                    return (
                      <label
                        key={br}
                        className={cn(
                          'flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer transition select-none',
                          checked
                            ? 'border-primary bg-primary/10 text-primary font-semibold'
                            : 'border-border/70 bg-background text-foreground hover:bg-muted/40',
                        )}
                      >
                        <span
                          className={cn(
                            'grid h-4 w-4 shrink-0 place-items-center rounded border transition',
                            checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background',
                          )}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={checked}
                          onChange={() => toggleInDraft('branches', br)}
                        />
                        <span className="truncate">{br}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-border/60 bg-muted/20 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setDraftFilters(EMPTY_FILTERS)}
                className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset All</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilters(draftFilters);
                    setFilterOpen(false);
                  }}
                  className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-primary-foreground shadow-xs hover:opacity-95 cursor-pointer"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Generate Booking Sales Report Modal (XLSX / CSV + Column Picker) ── */}
      {exportModalOpen && (() => {
        const targetCount =
          exportScope === 'selected' && selectedFilteredRows.length > 0
            ? selectedFilteredRows.length
            : filteredRows.length;
        return (
          <div
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
            onClick={() => setExportModalOpen(false)}
          >
            <div
              className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl border border-border bg-card shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-border/50 px-6 py-4 bg-muted/20 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">Generate Booking Sales Report</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Export {targetCount.toLocaleString()} completed booking{targetCount !== 1 ? 's' : ''} with custom columns
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setExportModalOpen(false)}
                  className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Export Scope (when a subset is selected) */}
                {selectedFilteredRows.length > 0 && selectedFilteredRows.length < filteredRows.length && (
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                      Export Scope
                    </label>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setExportScope('selected')}
                        className={cn(
                          'flex items-center justify-between p-2.5 rounded-xl border font-semibold transition cursor-pointer',
                          exportScope === 'selected'
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <span>Selected Bookings</span>
                        <span className="font-mono font-bold text-foreground">{selectedFilteredRows.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExportScope('all')}
                        className={cn(
                          'flex items-center justify-between p-2.5 rounded-xl border font-semibold transition cursor-pointer',
                          exportScope === 'all'
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <span>All Filtered Bookings</span>
                        <span className="font-mono font-bold text-foreground">{filteredRows.length}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 1. Format Selection (XLSX / CSV) */}
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                    1. Choose Report Format
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {/* XLSX */}
                    <button
                      type="button"
                      onClick={() => setExportFormat('xlsx')}
                      className={cn(
                        'flex flex-col items-start p-3.5 rounded-2xl border text-left transition cursor-pointer',
                        exportFormat === 'xlsx'
                          ? 'border-emerald-500/80 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                          : 'border-border bg-card hover:bg-muted/40',
                      )}
                    >
                      <div className="flex items-center justify-between w-full mb-1.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          <FileSpreadsheet className="h-4 w-4" />
                        </div>
                        {exportFormat === 'xlsx' && (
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
                      onClick={() => setExportFormat('csv')}
                      className={cn(
                        'flex flex-col items-start p-3.5 rounded-2xl border text-left transition cursor-pointer',
                        exportFormat === 'csv'
                          ? 'border-blue-500/80 bg-blue-500/10 ring-1 ring-blue-500/30'
                          : 'border-border bg-card hover:bg-muted/40',
                      )}
                    >
                      <div className="flex items-center justify-between w-full mb-1.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
                          <FileText className="h-4 w-4" />
                        </div>
                        {exportFormat === 'csv' && (
                          <span className="h-2 w-2 rounded-full bg-blue-500" />
                        )}
                      </div>
                      <span className="font-bold text-xs text-foreground">CSV Table</span>
                      <span className="text-[10px] text-muted-foreground mt-0.5">
                        UTF-8 comma-separated (.csv)
                      </span>
                    </button>
                  </div>
                </div>

                {/* 2. Column Selection */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        2. Select Report Columns
                      </label>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        <strong className="text-foreground">{selectedFieldIds.size}</strong> of {BOOKING_SALES_REPORT_FIELDS.length} columns selected
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedFieldIds(new Set(BOOKING_SALES_REPORT_FIELDS.map((f) => f.id)))}
                        className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Select All
                      </button>
                      <span className="text-muted-foreground/40">•</span>
                      <button
                        type="button"
                        onClick={() => setSelectedFieldIds(new Set())}
                        className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Deselect All
                      </button>
                    </div>
                  </div>

                  {/* Category Filter Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {REPORT_FIELD_CATEGORIES.map((cat) => {
                      const catFields = BOOKING_SALES_REPORT_FIELDS.filter((f) => f.category === cat);
                      const count = catFields.filter((f) => selectedFieldIds.has(f.id)).length;
                      const isAll = count === catFields.length;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleToggleFieldCategory(cat)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold border transition cursor-pointer',
                            isAll
                              ? 'bg-primary/10 border-primary/40 text-primary'
                              : count > 0
                              ? 'bg-muted border-border text-foreground'
                              : 'bg-background border-border/60 text-muted-foreground hover:bg-muted/40',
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto p-2 border border-border/50 rounded-2xl bg-muted/10">
                    {BOOKING_SALES_REPORT_FIELDS.map((field) => {
                      const isChecked = selectedFieldIds.has(field.id);
                      return (
                        <label
                          key={field.id}
                          className={cn(
                            'flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs cursor-pointer transition select-none',
                            isChecked
                              ? 'border-primary/40 bg-primary/5 text-foreground font-semibold'
                              : 'border-border/50 bg-card text-muted-foreground hover:text-foreground hover:bg-muted/40',
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleField(field.id)}
                            className="h-4 w-4 rounded border-border accent-primary cursor-pointer shrink-0"
                          />
                          <span className="truncate flex-1">{field.label}</span>
                          <span className="text-[10px] text-muted-foreground/80 shrink-0">{field.category}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-border/40 bg-muted/20 px-6 py-4 shrink-0">
                <span className="text-xs text-muted-foreground">
                  {selectedFieldIds.size === 0
                    ? 'Select at least 1 column'
                    : `${targetCount.toLocaleString()} row${targetCount !== 1 ? 's' : ''} · ${selectedFieldIds.size} col${selectedFieldIds.size !== 1 ? 's' : ''}`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExportModalOpen(false)}
                    className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={selectedFieldIds.size === 0 || targetCount === 0}
                    onClick={handleGenerateReport}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 px-5 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export {exportFormat.toUpperCase()}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Booking Details Popup Modal ── */}
      {detailBookingId && (
        <BookingDetailModal
          bookingId={detailBookingId}
          token={token || ''}
          onClose={() => setDetailBookingId(null)}
          onSuccess={() => void loadData()}
        />
      )}
    </DashboardShell>
  );
}
