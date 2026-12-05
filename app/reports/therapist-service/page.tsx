'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Wallet,
  Clock,
  TrendingUp,
  Building2,
  CalendarDays,
  Search,
  RefreshCw,
  Download,
  Loader2,
  AlertCircle,
  Award,
  BarChart3,
  Users,
  Percent,
  CheckCircle2,
  Check,
  Eye,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/dashboard/shell';
import { PageHeader } from '@/components/dashboard/page-header';
import { cn } from '@/lib/utils';
import { authedFetch } from '@/lib/authedFetch';
import { normalise, extractTherapistName, type Booking } from '@/components/bookings/BookingDetailPopup';
import { normalizeBranchName } from '@/lib/branches';
import { formatReportDate } from '@/lib/reportDate';
import { usePermissions } from '@/hooks/use-permissions';
import {
  TherapistCommissionWizard,
  type CommissionEligibleTherapist,
} from '@/components/reports/TherapistCommissionWizard';

// ── Types & Constants ──────────────────────────────────────────────────────────

type ActiveStatusKey = 'completed' | 'in_progress' | 'checked_in' | 'confirmed';
type ChartMetricMode = 'revenue' | 'sessions';
type SortByKey = 'totalRevenue' | 'completedRevenue' | 'totalSessions' | 'treatmentHours' | 'revenuePerHour';
type MainPageTab = 'performance' | 'hr';
type PaymentTypeKey = 'service_spa' | 'voucher';

interface SessionAllocation {
  bookingId: string;
  bookingNumber: string;
  dateIso: string;
  timeDisplay: string;
  branchName: string;
  bookingType: string;
  paymentType: PaymentTypeKey;
  status: string; // normalized lowercase
  therapistKey: string;
  therapistName: string;
  serviceName: string; // includes addons & extra minutes for that session
  addonNames: string[];
  extraMinutes: number;
  servicesPrice: number;
  addonsPrice: number;
  extraMinutesPrice: number;
  price: number;
  durationMinutes: number;
  currency: string;
  isPackage: boolean;
}

interface TherapistMetrics {
  therapistKey: string;
  therapistName: string;
  therapistFirstName: string;
  branches: string[];
  completedRevenue: number;
  inProgressRevenue: number;
  checkedInRevenue: number;
  confirmedRevenue: number;
  totalRevenue: number;
  completedSessions: number;
  inProgressSessions: number;
  checkedInSessions: number;
  confirmedSessions: number;
  cancelledCount: number;
  noShowCount: number;
  totalSessions: number;
  uniqueBookings: number;
  treatmentMinutes: number;
  treatmentHours: number;
  revenuePerHour: number;
  avgTicket: number;
  completionRatePct: number;
  currency: string;
}

const TZ = 'Asia/Kuwait';

const STATUS_META: Record<ActiveStatusKey, { label: string; color: string; badge: string }> = {
  completed:   { label: 'Completed',   color: '#10B981', badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  in_progress: { label: 'In Progress', color: '#8B5CF6', badge: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30' },
  checked_in:  { label: 'Checked In',  color: '#F59E0B', badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  confirmed:   { label: 'Confirmed',   color: '#0EA5E9', badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
};

const ACTIVE_STATUS_KEYS: ActiveStatusKey[] = ['completed', 'in_progress', 'checked_in', 'confirmed'];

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

const classifyPaymentType = (b: Booking): PaymentTypeKey => {
  const raw = (b.raw ?? {}) as Record<string, any>;
  const provider = String(b.payment_provider || b.payment_gateway || '').toLowerCase().trim();
  const method = String(b.payment_method || '').toLowerCase().trim();
  const payTypeRaw = String(raw.payment_type || '').toLowerCase().trim();

  const isVoucher =
    provider === 'gift_voucher' ||
    method === 'gift_voucher' ||
    payTypeRaw === 'gift_voucher' ||
    payTypeRaw === 'voucher' ||
    Boolean(raw.voucher_id) ||
    Boolean(raw.gift_voucher_id) ||
    Boolean(raw.redeemed_from_voucher_id) ||
    Boolean(raw.voucher_data);

  return isVoucher ? 'voucher' : 'service_spa';
};

const normalizeStatus = (s: unknown): string => {
  const v = String(s ?? '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (v === 'checkedin' || v === 'checked_id') return 'checked_in';
  if (v === 'inprogress') return 'in_progress';
  if (v === 'noshow') return 'no_show';
  return v;
};

const toCleanTherapistName = (raw: unknown): string => {
  const s = String(raw ?? '').trim();
  if (!s || s === '—') return '';
  const cleaned = s.replace(/\s+\.+$/, '').trim();
  return cleaned || s;
};

const toFirstName = (raw: string): string => {
  const s = toCleanTherapistName(raw);
  if (!s) return 'Unassigned';
  return s.split(/\s+/)[0] || s;
};

const fmtTimeKw = (raw: string | null | undefined): string => {
  if (!raw) return '—';
  const d = new Date(String(raw));
  return isNaN(d.getTime())
    ? '—'
    : d.toLocaleTimeString('en-US', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: true });
};

const fmtDateHeading = (iso: string): string => formatReportDate(iso);

function isPackageBookingRecord(b: Booking): boolean {
  const raw = (b.raw ?? {}) as Record<string, any>;
  const sd = (raw.service_data ?? {}) as Record<string, any>;
  const vd = (raw.voucher_data ?? {}) as Record<string, any>;
  const svcs = Array.isArray(b.services) ? b.services : [];
  const sessions = Array.isArray(b.sessions) ? b.sessions : [];

  if (
    raw.package_id || raw.package_name || raw.is_packaged_services || raw.is_package ||
    sd.package_id || sd.package_name || sd.is_packaged_services ||
    vd.is_package || vd.package_id || vd.package_name
  ) return true;

  if (svcs.some((s: any) => Boolean(s?.package_id || s?.package_name || s?.package_price || s?.is_packaged_services || s?.service_data?.package_id || s?.service_data?.is_packaged_services))) {
    return true;
  }
  if (sessions.some((s: any) => Boolean(s?.package_id || s?.package_name || s?.is_packaged_services) || (Array.isArray(s?.services) && s.services.some((sv: any) => Boolean(sv?.package_id || sv?.package_name || sv?.is_packaged_services))))) {
    return true;
  }
  if (String(b.service_name || '').toLowerCase().includes('package')) return true;
  if (sessions.length > 1) {
    const prices = sessions.map((s: any) => num(s.total_amount ?? s.session_price ?? s.price));
    if (prices.some((p) => p > 0) && prices.some((p) => p === 0)) return true;
  }
  return false;
}

function resolveEffectiveTotal(b: Booking, isPkg: boolean): number {
  const raw = (b.raw ?? {}) as Record<string, any>;
  const rawTotal = num(b.total_amount || b.total_price || b.service_price);
  if (!isPkg) return rawTotal;

  const sessions = Array.isArray(b.sessions) ? b.sessions : [];
  const firstSessSvc = Array.isArray((sessions[0] as any)?.services) ? (sessions[0] as any).services[0] : null;
  const svcs = Array.isArray(b.services) ? b.services : [];
  const vd = (raw.voucher_data ?? {}) as Record<string, any>;
  const sd = (raw.service_data ?? {}) as Record<string, any>;

  const pkgPrice = num(
    firstSessSvc?.package_price ?? (svcs[0] as any)?.package_price ??
    vd.package_price ?? sd.package_price ?? raw.package_price ??
    raw.base_price ?? raw.arrangement_price,
  );
  const addonPrice = num(raw.addon_price ?? b.addon_price);
  const extraPrice = num(raw.price_for_extra_minutes ?? raw.extra_minutes_price);
  const discount = num(raw.discount ?? b.discount);

  if (pkgPrice > 0 && addonPrice > 0 && extraPrice === 0 && rawTotal >= pkgPrice + addonPrice - discount - 0.01) {
    return Math.max(0, pkgPrice - discount);
  }
  return rawTotal;
}

function buildFullServiceName(
  baseName: string,
  addonNames: string[],
  extraMinutes: number,
  extraMinutesPrice: number,
): string {
  const parts = [baseName.trim() || 'Spa Service'];
  if (addonNames.length > 0) {
    parts.push(`+ Add-ons: ${addonNames.join(', ')}`);
  }
  if (extraMinutes > 0) {
    parts.push(`+ ${extraMinutes}m extra`);
  } else if (extraMinutesPrice > 0) {
    parts.push('+ Extra time');
  }
  return parts.join(' ');
}

function extractAllocations(bookings: Booking[]): SessionAllocation[] {
  const out: SessionAllocation[] = [];

  for (const b of bookings) {
    const status = normalizeStatus(b.status);
    if (!['completed', 'in_progress', 'checked_in', 'confirmed', 'cancelled', 'no_show'].includes(status)) {
      continue;
    }

    const raw = (b.raw ?? {}) as Record<string, any>;
    const dIso = dateKey(b.appointment_start || raw.appointment_start || raw.appointment_date || b.created_at);
    const branchName = normalizeBranchName(b.branch_name || 'Other Branch') || 'Other Branch';
    const currency = b.currency || 'KWD';
    const bookingNumber = b.booking_number || b.id.slice(0, 8);
    const bookingType = String(b.booking_type || raw.booking_type || 'branch_service').toLowerCase();
    const paymentType = classifyPaymentType(b);
    const isPkg = isPackageBookingRecord(b);
    const bookingTotal = resolveEffectiveTotal(b, isPkg);
    const sessions: any[] = Array.isArray(b.sessions) && b.sessions.length > 0
      ? b.sessions
      : (Array.isArray(raw.sessions) && raw.sessions.length > 0 ? raw.sessions : []);

    // 1. Prefer authoritative persisted completion ledger for completed bookings
    const persistedLedger: any[] =
      status === 'completed' && Array.isArray(raw.completed_therapist_services)
        ? raw.completed_therapist_services
        : [];

    if (persistedLedger.length > 0) {
      const ledgerSum = persistedLedger.reduce((acc, e) => acc + num(e?.total_price), 0);
      const ledgerScale = isPkg && bookingTotal > 0 && ledgerSum > bookingTotal + 0.01 ? bookingTotal / ledgerSum : 1;

      persistedLedger.forEach((entry) => {
        const thName = toCleanTherapistName(entry?.therapist_name || b.therapist_name) || 'Unassigned';
        const thKey = (thName !== 'Unassigned' ? thName : String(entry?.therapist_id || 'unassigned')).toLowerCase();
        const entrySvcs: any[] = Array.isArray(entry?.services) ? entry.services : [];
        const entryAddons: any[] = Array.isArray(entry?.addons) ? entry.addons : [];
        const addonNames = entryAddons
          .map((a) => String(a?.name || a?.addon_name || '').trim())
          .filter(Boolean);
        const extraMinutes = Number(entry?.extra_minutes ?? 0) || 0;

        const svcNames = entrySvcs.map((sv) => String(sv?.name || '').trim()).filter(Boolean).join(' + ');
        const baseServiceName = entry?.is_package && entry?.package_name
          ? (svcNames ? `${entry.package_name} — ${svcNames}` : String(entry.package_name))
          : (svcNames || b.service_name || 'Spa Service');

        const totalPrice = round3(num(entry?.total_price) * ledgerScale);
        let servicesPrice = round3(num(entry?.services_price) * ledgerScale);
        const addonsPrice = round3(num(entry?.addons_price) * ledgerScale);
        const extraMinutesPrice = round3(num(entry?.extra_minutes_price) * ledgerScale);
        if (servicesPrice + addonsPrice + extraMinutesPrice <= 0 && totalPrice > 0) {
          servicesPrice = totalPrice;
        }

        const matchedSess = entry?.session_id
          ? sessions.find((s) => String(s?.id || '') === String(entry.session_id))
          : null;
        const timeDisplay = fmtTimeKw(
          matchedSess?.appointment_start || matchedSess?.start_time || b.appointment_start || raw.appointment_start || entry?.completed_at,
        );

        out.push({
          bookingId: b.id,
          bookingNumber,
          dateIso: dIso,
          timeDisplay,
          branchName,
          bookingType,
          paymentType,
          status,
          therapistKey: thKey,
          therapistName: thName,
          serviceName: buildFullServiceName(baseServiceName, addonNames, extraMinutes, extraMinutesPrice),
          addonNames,
          extraMinutes,
          servicesPrice,
          addonsPrice,
          extraMinutesPrice,
          price: totalPrice,
          durationMinutes: Number(entry?.duration_minutes ?? 0) || Number(b.duration_minutes ?? 60) || 60,
          currency: String(entry?.currency || currency),
          isPackage: Boolean(entry?.is_package || isPkg),
        });
      });
      continue;
    }

    // 2. Sessions-based allocation (for confirmed / checked_in / in_progress / cancelled / no_show or legacy completed)
    if (sessions.length > 0) {
      const singleSess = sessions.length === 1;
      const bkAddons: any[] = Array.isArray(raw.addons) ? raw.addons : [];
      const bkAddonPrice = num(raw.addon_price ?? b.addon_price);
      const bkExtraPrice = num(raw.price_for_extra_minutes ?? raw.extra_minutes_price);

      // Build booking-wide addon catalog price map
      const addonCatMap = new Map<string, number>();
      for (const s of sessions) {
        const sList: any[] = Array.isArray(s?.services) ? s.services : [];
        for (const sv of sList) {
          const caList: any[] = Array.isArray(sv?.service_data?.addons) ? sv.service_data.addons : [];
          for (const ca of caList) {
            const cp = num(ca?.price ?? ca?.base_price);
            if (cp <= 0) continue;
            const aid = String(ca?.id ?? ca?.addon_id ?? '').trim().toLowerCase();
            const aname = String(ca?.name ?? ca?.addon_name ?? '').trim().toLowerCase();
            if (aid && !addonCatMap.has(aid)) addonCatMap.set(aid, cp);
            if (aname && !addonCatMap.has(aname)) addonCatMap.set(aname, cp);
          }
        }
      }

      const rawPools = sessions.map((sess: any) => {
        const sSvcs: any[] = Array.isArray(sess?.services) ? sess.services : [];
        const svSum = sSvcs.reduce(
          (acc, sv) => acc + num(sv?.discounted_price ?? sv?.total_price ?? sv?.price ?? sv?.base_price ?? sv?.service_data?.price ?? sv?.service_data?.base_price),
          0,
        );
        const catSum = sSvcs.reduce((acc, sv) => {
          const sd = sv?.service_data ?? {};
          const pkgCarrier = num(sv?.package_price) || bookingTotal;
          const sdBase = num(sd?.base_price ?? sd?.price ?? sv?.original_base_price);
          if (sdBase > 0 && (pkgCarrier <= 0 || Math.abs(sdBase - pkgCarrier) > 0.005)) return acc + sdBase;
          const arrPrices: any[] = Array.isArray(sd?.arrangement_prices) ? sd.arrangement_prices : [];
          const nonCouple = arrPrices
            .filter((ap) => num(ap?.price) > 0 && String(ap?.arrangement_type ?? '').toLowerCase() !== 'couple_room')
            .map((ap) => num(ap?.price));
          const allPos = arrPrices.filter((ap) => num(ap?.price) > 0).map((ap) => num(ap?.price));
          if (nonCouple.length > 0) return acc + Math.min(...nonCouple);
          if (allPos.length > 0) return acc + Math.min(...allPos);
          return acc + (sdBase || num(sv?.base_price ?? sv?.price));
        }, 0);

        const sAddons: any[] = Array.isArray(sess?.addons) && sess.addons.length > 0 ? sess.addons : (singleSess ? bkAddons : []);
        const addonNames = sAddons
          .map((a) => String(a?.name || a?.addon_name || '').trim())
          .filter(Boolean);
        const adCatSum = sAddons.reduce((acc, a) => {
          let ap = num(a?.original_price ?? a?.price ?? a?.base_price);
          if (ap <= 0) {
            const aid = String(a?.addon_id ?? a?.id ?? '').trim().toLowerCase();
            const aname = String(a?.name ?? a?.addon_name ?? '').trim().toLowerCase();
            ap = addonCatMap.get(aid) ?? addonCatMap.get(aname) ?? 0;
          }
          return acc + ap;
        }, 0);
        let adSum = isPkg ? adCatSum : sAddons.reduce((acc, a) => acc + num(a?.discounted_price ?? a?.price ?? a?.base_price), 0);
        if (!isPkg && adSum <= 0) adSum = num(sess?.addons_price ?? (singleSess ? bkAddonPrice : 0));

        let exSum = num(sess?.discounted_extra_price ?? sess?.price_for_extra_minutes ?? sess?.extra_price);
        if (exSum <= 0 && singleSess && bkExtraPrice > 0) exSum = bkExtraPrice;

        const extraMinutes = Number(
          sess?.extra_minutes ?? sess?.extra_duration ?? (singleSess ? (raw.extra_minutes ?? 0) : 0),
        ) || 0;

        let pool: number;
        if (isPkg) {
          pool = catSum + adCatSum + exSum > 0
            ? catSum + adCatSum + exSum
            : (svSum > 0 ? svSum + exSum : bookingTotal / sessions.length);
        } else {
          const computed = svSum + adSum + exSum;
          const sTotal = num(sess?.discounted_total_price ?? sess?.total_amount ?? sess?.session_price ?? sess?.price);
          pool = Math.max(computed, sTotal) > 0 ? Math.max(computed, sTotal) : bookingTotal / sessions.length;
        }

        return {
          pool,
          svWeight: isPkg ? (catSum > 0 ? catSum : svSum) : svSum,
          adWeight: isPkg ? adCatSum : adSum,
          exWeight: exSum,
          addonNames,
          extraMinutes,
        };
      });

      const sumPools = rawPools.reduce((a, c) => a + c.pool, 0);
      const scale = bookingTotal > 0 && sumPools > 0 ? bookingTotal / sumPools : 1;

      sessions.forEach((sess: any, sIdx: number) => {
        const thList: Array<{ key: string; name: string }> = [];
        const seenTh = new Set<string>();
        const pushTh = (nameRaw: unknown, idRaw: unknown) => {
          const nm = toCleanTherapistName(nameRaw);
          const idStr = idRaw ? String(idRaw).trim() : '';
          if (!nm && !idStr) return;
          const display = nm || 'Unassigned';
          const k = (nm || idStr || display).toLowerCase();
          if (seenTh.has(k)) return;
          seenTh.add(k);
          thList.push({ key: k, name: display });
        };

        pushTh(extractTherapistName(sess.therapist_data, sess.therapist_name, sess.therapist) || b.therapist_name, sess.therapist_data?.id || sess.therapist_data?.therapist_id || sess.therapist_id || b.therapist_id);
        pushTh(extractTherapistName(sess.secondary_therapist_data, sess.secondary_therapist_name, sess.secondary_therapist), sess.secondary_therapist_data?.id || sess.secondary_therapist_data?.therapist_id || sess.secondary_therapist_id);
        pushTh(extractTherapistName(sess.tertiary_therapist_data, sess.tertiary_therapist_name, sess.tertiary_therapist), sess.tertiary_therapist_data?.id || sess.tertiary_therapist_data?.therapist_id || sess.tertiary_therapist_id);

        if (singleSess) {
          pushTh(b.secondary_therapist_name, b.secondary_therapist_id);
          pushTh(extractTherapistName(raw.tertiary_therapist_data, raw.tertiary_therapist_name, raw.tertiary_therapist), raw.tertiary_therapist_id || raw.tertiary_therapist_data?.id);
        }
        if (thList.length === 0) thList.push({ key: 'unassigned', name: 'Unassigned' });

        const sSvcs: any[] = Array.isArray(sess?.services) ? sess.services : [];
        const baseSvcName = sSvcs.map((sv) => String(sv?.service_data?.name || sv?.service_name || sv?.name || '').trim()).filter(Boolean).join(' + ') || b.service_name || 'Spa Service';
        const dur = Number(sess?.total_session_duration ?? sess?.duration_minutes ?? 0) || Number(b.duration_minutes ?? 60) || 60;
        const poolObj = rawPools[sIdx];
        const perThPrice = round3((poolObj.pool * scale) / thList.length);

        const wSum = poolObj.svWeight + poolObj.adWeight + poolObj.exWeight;
        let servicesPrice = perThPrice;
        let addonsPrice = 0;
        let extraMinutesPrice = 0;
        if (wSum > 0) {
          addonsPrice = round3(perThPrice * (poolObj.adWeight / wSum));
          extraMinutesPrice = round3(perThPrice * (poolObj.exWeight / wSum));
          servicesPrice = round3(Math.max(0, perThPrice - addonsPrice - extraMinutesPrice));
        }

        const timeDisplay = fmtTimeKw(sess?.appointment_start || sess?.start_time || b.appointment_start || raw.appointment_start);
        const fullServiceName = buildFullServiceName(baseSvcName, poolObj.addonNames, poolObj.extraMinutes, extraMinutesPrice);

        thList.forEach((th) => {
          out.push({
            bookingId: b.id,
            bookingNumber,
            dateIso: dIso,
            timeDisplay,
            branchName,
            bookingType,
            paymentType,
            status,
            therapistKey: th.key,
            therapistName: th.name,
            serviceName: fullServiceName,
            addonNames: poolObj.addonNames,
            extraMinutes: poolObj.extraMinutes,
            servicesPrice,
            addonsPrice,
            extraMinutesPrice,
            price: perThPrice,
            durationMinutes: dur,
            currency,
            isPackage: isPkg,
          });
        });
      });
      continue;
    }

    // 3. No sessions array: booking-level therapists
    const thList: Array<{ key: string; name: string }> = [];
    const seenTh = new Set<string>();
    const pushTh = (nameRaw: unknown, idRaw: unknown) => {
      const nm = toCleanTherapistName(nameRaw);
      const idStr = idRaw ? String(idRaw).trim() : '';
      if (!nm && !idStr) return;
      const display = nm || 'Unassigned';
      const k = (nm || idStr || display).toLowerCase();
      if (seenTh.has(k)) return;
      seenTh.add(k);
      thList.push({ key: k, name: display });
    };
    pushTh(b.therapist_name, raw.therapist_data?.id || raw.therapist_data?.therapist_id || b.therapist_id);
    pushTh(b.secondary_therapist_name, raw.secondary_therapist_data?.id || raw.secondary_therapist_data?.therapist_id || b.secondary_therapist_id);
    pushTh(extractTherapistName(raw.tertiary_therapist_data, raw.tertiary_therapist_name, raw.tertiary_therapist), raw.tertiary_therapist_data?.id || raw.tertiary_therapist_data?.therapist_id || raw.tertiary_therapist_id);
    if (thList.length === 0) thList.push({ key: 'unassigned', name: 'Unassigned' });

    const bkAddons: any[] = Array.isArray(raw.addons) ? raw.addons : [];
    const addonNames = bkAddons.map((a) => String(a?.name || a?.addon_name || '').trim()).filter(Boolean);
    const extraMinutes = Number(raw.extra_minutes ?? 0) || 0;
    const perTh = round3(bookingTotal / thList.length);
    const bkAdPrice = isPkg ? 0 : num(raw.addon_price ?? b.addon_price);
    const bkExPrice = num(raw.price_for_extra_minutes ?? raw.extra_minutes_price);
    const addonsPrice = round3(Math.min(perTh, bkAdPrice / thList.length));
    const extraMinutesPrice = round3(Math.min(Math.max(0, perTh - addonsPrice), bkExPrice / thList.length));
    const servicesPrice = round3(Math.max(0, perTh - addonsPrice - extraMinutesPrice));
    const dur = Number(b.total_duration ?? b.duration_minutes ?? 60) || 60;
    const timeDisplay = fmtTimeKw(b.appointment_start || raw.appointment_start);
    const fullServiceName = buildFullServiceName(b.service_name || 'Spa Service', addonNames, extraMinutes, extraMinutesPrice);

    thList.forEach((th) => {
      out.push({
        bookingId: b.id,
        bookingNumber,
        dateIso: dIso,
        timeDisplay,
        branchName,
        bookingType,
        paymentType,
        status,
        therapistKey: th.key,
        therapistName: th.name,
        serviceName: fullServiceName,
        addonNames,
        extraMinutes,
        servicesPrice,
        addonsPrice,
        extraMinutesPrice,
        price: perTh,
        durationMinutes: dur,
        currency,
        isPackage: isPkg,
      });
    });
  }

  return out;
}

// ── Custom Stacked Bar Tooltip ─────────────────────────────────────────────────

function TherapistBarTooltip({ active, payload, metricMode }: any) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as TherapistMetrics | undefined;
  if (!row) return null;

  return (
    <div className="rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md p-3.5 shadow-xl text-xs min-w-[230px]">
      <div className="flex items-center justify-between gap-3 pb-2 mb-2 border-b border-border/50">
        <div>
          <p className="font-bold text-foreground text-sm">{row.therapistName}</p>
          <p className="text-[11px] text-muted-foreground">{row.branches.join(' · ') || '—'}</p>
        </div>
        <span className="font-mono font-extrabold text-primary text-sm">
          {metricMode === 'revenue' ? `${kwd(row.totalRevenue)} ${row.currency}` : `${row.totalSessions} sess`}
        </span>
      </div>
      <div className="space-y-1.5">
        {ACTIVE_STATUS_KEYS.map((st) => {
          const val = st === 'completed'
            ? (metricMode === 'revenue' ? row.completedRevenue : row.completedSessions)
            : st === 'in_progress'
            ? (metricMode === 'revenue' ? row.inProgressRevenue : row.inProgressSessions)
            : st === 'checked_in'
            ? (metricMode === 'revenue' ? row.checkedInRevenue : row.checkedInSessions)
            : (metricMode === 'revenue' ? row.confirmedRevenue : row.confirmedSessions);
          const cnt = st === 'completed' ? row.completedSessions
            : st === 'in_progress' ? row.inProgressSessions
            : st === 'checked_in' ? row.checkedInSessions
            : row.confirmedSessions;
          return (
            <div key={st} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: STATUS_META[st].color }} />
                {STATUS_META[st].label}
              </span>
              <span className="font-mono font-semibold text-foreground">
                {metricMode === 'revenue'
                  ? `${kwd(val)} ${row.currency} (${cnt})`
                  : `${cnt} sessions`}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-2.5 pt-2 border-t border-border/50 grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
        <span>Hours: <strong className="text-foreground">{row.treatmentHours.toFixed(1)}h</strong></span>
        <span>Yield: <strong className="text-foreground">{kwd(row.revenuePerHour)}/h</strong></span>
        <span>Avg Ticket: <strong className="text-foreground">{kwd(row.avgTicket)}</strong></span>
        <span>Completion: <strong className="text-foreground">{row.completionRatePct.toFixed(0)}%</strong></span>
      </div>
    </div>
  );
}

// ── Page Component ─────────────────────────────────────────────────────────────

export default function TherapistServiceReportPage() {
  const today = todayKw();
  const [fromDate, setFromDate] = useState(`${today.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(today);
  const [branchFilter, setBranchFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState<'' | PaymentTypeKey>('');
  const [search, setSearch] = useState('');
  const [enabledStatuses, setEnabledStatuses] = useState<Record<ActiveStatusKey, boolean>>({
    completed: true,
    in_progress: true,
    checked_in: true,
    confirmed: true,
  });
  const [metricMode, setMetricMode] = useState<ChartMetricMode>('revenue');
  const [sortBy, setSortBy] = useState<SortByKey>('totalRevenue');
  const { canViewTherapistCommission, canUpdateTherapistCommission } = usePermissions();
  const [activeTab, setActiveTab] = useState<MainPageTab>('performance');
  const [therapistProfiles, setTherapistProfiles] = useState<Record<string, { employeeId: string; rate: number }>>({});
  const [draftRates, setDraftRates] = useState<Record<string, string>>({});
  const [savingRateKey, setSavingRateKey] = useState<string | null>(null);
  const [globalOverrideEnabled, setGlobalOverrideEnabled] = useState<boolean>(false);
  const [globalOverrideRate, setGlobalOverrideRate] = useState<number>(10);
  const [selectedTherapists, setSelectedTherapists] = useState<string[]>([]);
  const [showCommissionWizard, setShowCommissionWizard] = useState(false);
  const [drilldown, setDrilldown] = useState<{
    therapistKey: string;
    therapistName: string;
    status: 'all' | ActiveStatusKey;
    completedOnly?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!drilldown) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrilldown(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drilldown]);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [branchOptions, setBranchOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const branchRes = await authedFetch('/api/v1/branches/?page_size=200').catch(() => null);
      if (branchRes && branchRes.ok) {
        const bJson = await branchRes.json().catch(() => ({}));
        const bList: any[] = Array.isArray(bJson) ? bJson : (bJson?.data ?? bJson?.results ?? []);
        const names = Array.from(
          new Set(bList.map((b) => normalizeBranchName(String(b.name ?? b.branch_name ?? ''))).filter(Boolean)),
        ).sort((a, b) => a.localeCompare(b));
        setBranchOptions(names);
      }

      // Load therapist employees' individual commission rates when user has view/update permission
      if (canViewTherapistCommission) {
        const empRes = await authedFetch('/api/v1/employees?is_therapist=true&page_size=200').catch(() => null);
        if (empRes && empRes.ok) {
          const eJson = await empRes.json().catch(() => ({}));
          const eList: any[] = Array.isArray(eJson) ? eJson : (eJson?.data ?? eJson?.results ?? []);
          const profileMap: Record<string, { employeeId: string; rate: number }> = {};
          const firstNameCounts = new Map<string, number>();
          const firstNameEntries: Array<{ firstKey: string; entry: { employeeId: string; rate: number } }> = [];

          for (const emp of eList) {
            const employeeId = String(emp?.id ?? '').trim();
            if (!employeeId) continue;
            const rate =
              emp?.commission_rate !== undefined && emp?.commission_rate !== null
                ? Number(emp.commission_rate)
                : 10;
            const entry = { employeeId, rate: isNaN(rate) ? 10 : rate };
            const fullName = toCleanTherapistName(
              [emp?.first_name, emp?.last_name].filter(Boolean).join(' ') || emp?.name,
            );
            const thId = String(emp?.therapist_id ?? '').trim().toLowerCase();
            if (thId) profileMap[thId] = entry;
            profileMap[employeeId.toLowerCase()] = entry;
            if (fullName) {
              profileMap[fullName.toLowerCase()] = entry;
              const fk = toFirstName(fullName).toLowerCase();
              firstNameCounts.set(fk, (firstNameCounts.get(fk) ?? 0) + 1);
              firstNameEntries.push({ firstKey: fk, entry });
            }
          }
          // Add unique first-name fallbacks for therapists whose booking name is first-name only
          for (const { firstKey, entry } of firstNameEntries) {
            if (firstNameCounts.get(firstKey) === 1 && !profileMap[firstKey]) {
              profileMap[firstKey] = entry;
            }
          }
          setTherapistProfiles(profileMap);
        }
      }

      const all: Record<string, unknown>[] = [];
      for (let page = 1; page <= 40; page++) {
        const params = new URLSearchParams({
          page: String(page),
          page_size: '100',
        });
        if (fromDate) params.set('from_date', fromDate);
        if (toDate) params.set('to_date', toDate);

        const res = await authedFetch(`/api/v1/bookings?${params.toString()}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error?.message ?? json?.detail ?? json?.message ?? `Failed to load bookings (${res.status})`);
        }
        const list: Record<string, unknown>[] = Array.isArray(json)
          ? json
          : (json?.data ?? json?.results ?? json?.items ?? []);
        all.push(...list);
        if (!Array.isArray(list) || list.length < 100) break;
      }

      setBookings(all.map((r) => normalise(r)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load therapist service report');
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, canViewTherapistCommission]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allAllocations = useMemo(() => extractAllocations(bookings), [bookings]);

  // Filtered allocations (by date, branch, booking type, search)
  const scopedAllocations = useMemo(() => {
    const q = search.trim().toLowerCase();
    const brNorm = branchFilter.trim().toLowerCase();
    const typeNorm = typeFilter.trim().toLowerCase();

    return allAllocations.filter((a) => {
      if (fromDate && a.dateIso && a.dateIso < fromDate) return false;
      if (toDate && a.dateIso && a.dateIso > toDate) return false;
      if (brNorm && a.branchName.toLowerCase() !== brNorm) return false;
      if (typeNorm) {
        if (typeNorm === 'home_service' && a.bookingType !== 'home_service') return false;
        if (typeNorm === 'branch_service' && a.bookingType !== 'branch_service') return false;
        if (typeNorm === 'package' && !a.isPackage) return false;
      }
      if (paymentTypeFilter && a.paymentType !== paymentTypeFilter) return false;
      if (q && !a.therapistName.toLowerCase().includes(q) && !a.serviceName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allAllocations, fromDate, toDate, branchFilter, typeFilter, paymentTypeFilter, search]);

  // Aggregate per-therapist metrics
  const therapistMetrics = useMemo<TherapistMetrics[]>(() => {
    const map = new Map<string, {
      therapistKey: string;
      therapistName: string;
      branches: Set<string>;
      bookingIds: Set<string>;
      completedRevenue: number;
      inProgressRevenue: number;
      checkedInRevenue: number;
      confirmedRevenue: number;
      completedSessions: number;
      inProgressSessions: number;
      checkedInSessions: number;
      confirmedSessions: number;
      cancelledCount: number;
      noShowCount: number;
      treatmentMinutes: number;
      currency: string;
    }>();

    for (const a of scopedAllocations) {
      let bucket = map.get(a.therapistKey);
      if (!bucket) {
        bucket = {
          therapistKey: a.therapistKey,
          therapistName: a.therapistName,
          branches: new Set<string>(),
          bookingIds: new Set<string>(),
          completedRevenue: 0,
          inProgressRevenue: 0,
          checkedInRevenue: 0,
          confirmedRevenue: 0,
          completedSessions: 0,
          inProgressSessions: 0,
          checkedInSessions: 0,
          confirmedSessions: 0,
          cancelledCount: 0,
          noShowCount: 0,
          treatmentMinutes: 0,
          currency: a.currency,
        };
        map.set(a.therapistKey, bucket);
      }
      if (a.branchName && a.branchName !== '—') bucket.branches.add(a.branchName);

      if (a.status === 'cancelled') {
        bucket.cancelledCount += 1;
        continue;
      }
      if (a.status === 'no_show') {
        bucket.noShowCount += 1;
        continue;
      }

      if (a.status === 'completed' && enabledStatuses.completed) {
        bucket.completedRevenue += a.price;
        bucket.completedSessions += 1;
        bucket.treatmentMinutes += a.durationMinutes;
        bucket.bookingIds.add(a.bookingId);
      } else if (a.status === 'in_progress' && enabledStatuses.in_progress) {
        bucket.inProgressRevenue += a.price;
        bucket.inProgressSessions += 1;
        bucket.treatmentMinutes += a.durationMinutes;
        bucket.bookingIds.add(a.bookingId);
      } else if (a.status === 'checked_in' && enabledStatuses.checked_in) {
        bucket.checkedInRevenue += a.price;
        bucket.checkedInSessions += 1;
        bucket.treatmentMinutes += a.durationMinutes;
        bucket.bookingIds.add(a.bookingId);
      } else if (a.status === 'confirmed' && enabledStatuses.confirmed) {
        bucket.confirmedRevenue += a.price;
        bucket.confirmedSessions += 1;
        bucket.treatmentMinutes += a.durationMinutes;
        bucket.bookingIds.add(a.bookingId);
      }
    }

    const list: TherapistMetrics[] = [];
    Array.from(map.values()).forEach((b) => {
      const totalRevenue = round3(b.completedRevenue + b.inProgressRevenue + b.checkedInRevenue + b.confirmedRevenue);
      const totalSessions = b.completedSessions + b.inProgressSessions + b.checkedInSessions + b.confirmedSessions;
      if (totalSessions === 0 && totalRevenue === 0) return;
      const treatmentHours = b.treatmentMinutes / 60;
      const denom = b.completedSessions + b.cancelledCount + b.noShowCount;
      const completionRatePct = denom > 0 ? (b.completedSessions / denom) * 100 : 100;

      list.push({
        therapistKey: b.therapistKey,
        therapistName: b.therapistName,
        therapistFirstName: toFirstName(b.therapistName),
        branches: Array.from(b.branches).sort(),
        completedRevenue: round3(b.completedRevenue),
        inProgressRevenue: round3(b.inProgressRevenue),
        checkedInRevenue: round3(b.checkedInRevenue),
        confirmedRevenue: round3(b.confirmedRevenue),
        totalRevenue,
        completedSessions: b.completedSessions,
        inProgressSessions: b.inProgressSessions,
        checkedInSessions: b.checkedInSessions,
        confirmedSessions: b.confirmedSessions,
        cancelledCount: b.cancelledCount,
        noShowCount: b.noShowCount,
        totalSessions,
        uniqueBookings: b.bookingIds.size,
        treatmentMinutes: b.treatmentMinutes,
        treatmentHours,
        revenuePerHour: treatmentHours > 0 ? round3(totalRevenue / treatmentHours) : 0,
        avgTicket: totalSessions > 0 ? round3(totalRevenue / totalSessions) : 0,
        completionRatePct,
        currency: b.currency,
      });
    });

    list.sort((a, b) => (b[sortBy] as number) - (a[sortBy] as number) || b.totalRevenue - a.totalRevenue);
    return list;
  }, [scopedAllocations, enabledStatuses, sortBy]);

  const getTherapistCommissionInfo = useCallback(
    (t: TherapistMetrics): { rate: number; individualRate: number; employeeId: string | null; isOverridden: boolean } => {
      const profile =
        therapistProfiles[t.therapistKey] ??
        therapistProfiles[toCleanTherapistName(t.therapistName).toLowerCase()] ??
        therapistProfiles[toFirstName(t.therapistName).toLowerCase()];
      const individualRate = profile?.rate ?? 10;
      const rate = globalOverrideEnabled ? globalOverrideRate : individualRate;
      return {
        rate,
        individualRate,
        employeeId: profile?.employeeId ?? null,
        isOverridden: globalOverrideEnabled,
      };
    },
    [therapistProfiles, globalOverrideEnabled, globalOverrideRate],
  );

  // Eligible therapists & filtered bookings for the Service Commission Report Wizard
  // (strictly scoped to the active date range & page filters, using each therapist's individual rate)
  const eligibleCommissionTherapists = useMemo<CommissionEligibleTherapist[]>(
    () =>
      therapistMetrics
        .filter((t) => t.completedSessions > 0 && t.completedRevenue > 0)
        .map((t) => ({
          key: t.therapistKey,
          name: t.therapistName,
          firstName: t.therapistFirstName,
          branches: t.branches,
          completedSessions: t.completedSessions,
          completedRevenue: t.completedRevenue,
          rate: getTherapistCommissionInfo(t).individualRate,
        })),
    [therapistMetrics, getTherapistCommissionInfo],
  );

  const filteredBookingsForCommission = useMemo(() => {
    const allowedIds = new Set(
      scopedAllocations
        .filter((a) => a.status === 'completed')
        .map((a) => a.bookingId),
    );
    return bookings.filter((b) => allowedIds.has(b.id));
  }, [bookings, scopedAllocations]);

  const handleSaveTherapistRate = async (t: TherapistMetrics) => {
    if (!canUpdateTherapistCommission) return;
    const info = getTherapistCommissionInfo(t);
    if (!info.employeeId) return;
    const rawDraft = draftRates[t.therapistKey];
    const parsed = parseFloat(rawDraft ?? String(info.individualRate));
    if (isNaN(parsed) || parsed < 0 || parsed > 100) return;
    const cleanRate = Number(parsed.toFixed(2));

    setSavingRateKey(t.therapistKey);
    try {
      const res = await authedFetch(`/api/v1/employees/${info.employeeId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commission_rate: cleanRate }),
      });
      if (res.ok) {
        setTherapistProfiles((prev) => {
          const next = { ...prev };
          const empId = info.employeeId as string;
          Object.keys(next).forEach((k) => {
            if (next[k].employeeId === empId) {
              next[k] = { ...next[k], rate: cleanRate };
            }
          });
          next[t.therapistKey] = { employeeId: empId, rate: cleanRate };
          return next;
        });
        setDraftRates((prev) => {
          const next = { ...prev };
          delete next[t.therapistKey];
          return next;
        });
      }
    } finally {
      setSavingRateKey(null);
    }
  };

  // Executive KPIs
  const kpis = useMemo(() => {
    let completedRev = 0;
    let inProgressRev = 0;
    let checkedInRev = 0;
    let confirmedRev = 0;
    let totalSessions = 0;
    let completedSessions = 0;
    let cancelled = 0;
    let noShow = 0;
    let totalHours = 0;
    let estCommission = 0;

    for (const t of therapistMetrics) {
      completedRev += t.completedRevenue;
      inProgressRev += t.inProgressRevenue;
      checkedInRev += t.checkedInRevenue;
      confirmedRev += t.confirmedRevenue;
      totalSessions += t.totalSessions;
      completedSessions += t.completedSessions;
      cancelled += t.cancelledCount;
      noShow += t.noShowCount;
      totalHours += t.treatmentHours;
      if (canViewTherapistCommission) {
        const { rate } = getTherapistCommissionInfo(t);
        estCommission += round3((t.completedRevenue * rate) / 100);
      }
    }

    const totalRev = round3(completedRev + inProgressRev + checkedInRev + confirmedRev);
    const activeTherapists = therapistMetrics.length;
    const avgRevPerTherapist = activeTherapists > 0 ? round3(totalRev / activeTherapists) : 0;
    const avgHoursPerTherapist = activeTherapists > 0 ? totalHours / activeTherapists : 0;
    const avgRevPerHour = totalHours > 0 ? round3(totalRev / totalHours) : 0;
    const realizationPct = totalRev > 0 ? (completedRev / totalRev) * 100 : 0;
    const reliabilityDenom = completedSessions + cancelled + noShow;
    const reliabilityPct = reliabilityDenom > 0 ? (completedSessions / reliabilityDenom) * 100 : 100;
    estCommission = round3(estCommission);
    const top5Rev = therapistMetrics.slice(0, 5).reduce((s, t) => s + t.totalRevenue, 0);
    const top5SharePct = totalRev > 0 ? (top5Rev / totalRev) * 100 : 0;

    return {
      totalRev,
      completedRev: round3(completedRev),
      inProgressRev: round3(inProgressRev),
      checkedInRev: round3(checkedInRev),
      confirmedRev: round3(confirmedRev),
      pipelineRev: round3(inProgressRev + checkedInRev + confirmedRev),
      totalSessions,
      completedSessions,
      activeTherapists,
      avgRevPerTherapist,
      totalHours,
      avgHoursPerTherapist,
      avgRevPerHour,
      realizationPct,
      reliabilityPct,
      estCommission,
      top5SharePct,
    };
  }, [therapistMetrics, canViewTherapistCommission, getTherapistCommissionInfo]);

  // Drilldown modal data (therapist + clicked status, grouped by date)
  const drilldownData = useMemo(() => {
    if (!drilldown) return null;
    const allForTherapist = scopedAllocations.filter((a) => a.therapistKey === drilldown.therapistKey);

    const statusSummary: Record<ActiveStatusKey, { count: number; total: number }> = {
      completed: { count: 0, total: 0 },
      in_progress: { count: 0, total: 0 },
      checked_in: { count: 0, total: 0 },
      confirmed: { count: 0, total: 0 },
    };
    const allSummary = { count: 0, total: 0 };
    for (const a of allForTherapist) {
      if (ACTIVE_STATUS_KEYS.includes(a.status as ActiveStatusKey)) {
        const st = a.status as ActiveStatusKey;
        statusSummary[st].count += 1;
        statusSummary[st].total = round3(statusSummary[st].total + a.price);
        if (enabledStatuses[st]) {
          allSummary.count += 1;
          allSummary.total = round3(allSummary.total + a.price);
        }
      }
    }

    const matched =
      drilldown.status === 'all'
        ? allForTherapist.filter(
            (a) =>
              ACTIVE_STATUS_KEYS.includes(a.status as ActiveStatusKey) &&
              enabledStatuses[a.status as ActiveStatusKey],
          )
        : allForTherapist.filter((a) => a.status === drilldown.status);
    const byDate = new Map<string, SessionAllocation[]>();
    for (const item of matched) {
      const key = item.dateIso || 'Unknown';
      const arr = byDate.get(key) ?? [];
      arr.push(item);
      byDate.set(key, arr);
    }

    const dateGroups = Array.from(byDate.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateIso, items]) => {
        const dayServicesTotal = round3(items.reduce((s, i) => s + i.servicesPrice, 0));
        const dayAddonsTotal = round3(items.reduce((s, i) => s + i.addonsPrice, 0));
        const dayExtraTotal = round3(items.reduce((s, i) => s + i.extraMinutesPrice, 0));
        const dayTotal = round3(items.reduce((s, i) => s + i.price, 0));
        return { dateIso, items, dayServicesTotal, dayAddonsTotal, dayExtraTotal, dayTotal };
      });

    const grandServicesTotal = round3(matched.reduce((s, i) => s + i.servicesPrice, 0));
    const grandAddonsTotal = round3(matched.reduce((s, i) => s + i.addonsPrice, 0));
    const grandExtraTotal = round3(matched.reduce((s, i) => s + i.extraMinutesPrice, 0));
    const grandTotal = round3(matched.reduce((s, i) => s + i.price, 0));
    const currency = matched[0]?.currency || allForTherapist[0]?.currency || 'KWD';

    return {
      allSummary,
      statusSummary,
      dateGroups,
      totalCount: matched.length,
      grandServicesTotal,
      grandAddonsTotal,
      grandExtraTotal,
      grandTotal,
      currency,
    };
  }, [drilldown, scopedAllocations, enabledStatuses]);

  // HR row selection helpers
  const visibleSelectedSet = useMemo(() => {
    const visible = new Set(therapistMetrics.map((t) => t.therapistKey));
    return new Set(selectedTherapists.filter((k) => visible.has(k)));
  }, [selectedTherapists, therapistMetrics]);

  const allVisibleSelected = therapistMetrics.length > 0 && visibleSelectedSet.size === therapistMetrics.length;

  const toggleSelectTherapist = (key: string) => {
    setSelectedTherapists((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const toggleSelectAllTherapists = () => {
    if (allVisibleSelected) {
      setSelectedTherapists([]);
    } else {
      setSelectedTherapists(therapistMetrics.map((t) => t.therapistKey));
    }
  };

  // CSV Export (all visible rows or selected rows)
  const handleExportCsv = (rowsToExport?: TherapistMetrics[], fileSuffix = '') => {
    const rows = rowsToExport ?? therapistMetrics;
    if (rows.length === 0) return;
    const headers = [
      'From Date',
      'To Date',
      'Therapist',
      'Branches',
      'Completed (KWD)',
      'In Progress (KWD)',
      'Checked In (KWD)',
      'Confirmed (KWD)',
      'Total Service Price (KWD)',
      'Completed Sessions',
      'Total Sessions',
      'Treatment Hours',
      'Revenue / Hour (KWD)',
      'Avg Ticket (KWD)',
      'Completion Rate (%)',
      ...(canViewTherapistCommission ? ['Commission Rate (%)', 'Est. Commission (KWD)'] : []),
    ];
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const fromFormatted = fromDate ? formatReportDate(fromDate) : 'All';
    const toFormatted = formatReportDate(toDate || today);
    const lines = [
      headers.map(esc).join(','),
      ...rows.map((t) => {
        const { rate } = getTherapistCommissionInfo(t);
        const comm = round3((t.completedRevenue * rate) / 100);
        return [
          fromFormatted,
          toFormatted,
          t.therapistName,
          t.branches.join(' / '),
          kwd(t.completedRevenue),
          kwd(t.inProgressRevenue),
          kwd(t.checkedInRevenue),
          kwd(t.confirmedRevenue),
          kwd(t.totalRevenue),
          t.completedSessions,
          t.totalSessions,
          t.treatmentHours.toFixed(2),
          kwd(t.revenuePerHour),
          kwd(t.avgTicket),
          t.completionRatePct.toFixed(1),
          ...(canViewTherapistCommission ? [rate.toFixed(2), kwd(comm)] : []),
        ].map(esc).join(',');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `therapist-service-report-${fromDate || 'all'}-to-${toDate || today}${fileSuffix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleStatus = (st: ActiveStatusKey) => {
    setEnabledStatuses((prev) => ({ ...prev, [st]: !prev[st] }));
  };

  const chartHeight = Math.max(340, therapistMetrics.length * 42);

  return (
    <DashboardShell>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title="Therapist Service Report"
          subtitle="Per-therapist service performance by booking status and HR productivity analytics"
        />
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border/60 bg-card px-3.5 py-2 text-xs font-bold text-foreground hover:bg-muted/50 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv()}
            disabled={therapistMetrics.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 transition cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* ── MAIN PAGE TABS: THERAPIST SERVICE PERFORMANCE / HR & FINANCE ── */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-2xl border border-border/60 bg-card p-1.5 gap-1 shadow-xs">
          {[
            { id: 'performance' as const, label: 'Therapist Service Performance', Icon: BarChart3 },
            { id: 'hr' as const,          label: 'HR & Finance',                  Icon: Users },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={cn(
                'flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer',
                activeTab === id
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/40',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'hr' && canUpdateTherapistCommission && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-primary/30 bg-card px-3.5 py-1.5 text-xs shadow-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={globalOverrideEnabled}
                onChange={(e) => setGlobalOverrideEnabled(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-border accent-primary cursor-pointer"
              />
              <span className="font-bold text-foreground">Global Commission Override</span>
            </label>
            {globalOverrideEnabled ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={globalOverrideRate}
                  onChange={(e) => setGlobalOverrideRate(Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)))}
                  className="w-16 rounded-lg border border-primary/40 bg-background px-2 py-0.5 text-xs font-mono font-bold text-primary text-right"
                />
                <span className="font-bold text-primary">%</span>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  Overwriting individual rates
                </span>
              </div>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                Using individual therapist rates
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── Filter Controls (Full on Performance tab; shared state on both tabs) ── */}
      <div className="mt-4 rounded-2xl border border-border/60 bg-card p-4 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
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

          {/* Date pickers */}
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

          {/* Branch filter */}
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

          {/* Booking / Service type filter */}
          {activeTab === 'performance' && (
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-border/60 bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
            >
              <option value="">All Service Types</option>
              <option value="branch_service">Branch Services</option>
              <option value="home_service">Home Services</option>
              <option value="package">Packaged Services</option>
            </select>
          )}

          {/* Payment type filter (Service/Spa & Voucher) */}
          <select
            value={paymentTypeFilter}
            onChange={(e) => setPaymentTypeFilter(e.target.value as '' | PaymentTypeKey)}
            className="rounded-xl border border-border/60 bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
          >
            <option value="">All Payment Types</option>
            <option value="service_spa">Service / Spa</option>
            <option value="voucher">Voucher</option>
          </select>

          {/* Search */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search therapist or service..."
              className="w-full rounded-xl border border-border/60 bg-background pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
            />
          </div>
        </div>

        {/* Status pills & sort */}
        {activeTab === 'performance' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/40">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Include Statuses:</span>
              {ACTIVE_STATUS_KEYS.map((st) => {
                const on = enabledStatuses[st];
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => toggleStatus(st)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer',
                      on ? STATUS_META[st].badge : 'border-border/50 bg-muted/30 text-muted-foreground opacity-55',
                    )}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_META[st].color }} />
                    {STATUS_META[st].label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-muted-foreground">Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortByKey)}
                className="rounded-xl border border-border/60 bg-background px-2.5 py-1 text-xs font-semibold text-foreground"
              >
                <option value="totalRevenue">Total Service Price</option>
                <option value="completedRevenue">Completed Revenue</option>
                <option value="totalSessions">Sessions Count</option>
                <option value="treatmentHours">Treatment Hours</option>
                <option value="revenuePerHour">Revenue / Hour</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* ── Loading / Error States ── */}
      {error && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="mt-10 flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm font-medium">Calculating therapist service metrics…</p>
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* ── TAB 1: THERAPIST SERVICE PERFORMANCE ── */}
          {activeTab === 'performance' && (
            <>
              {/* ── KPI Strip ── */}
              <div className={cn('grid grid-cols-2 gap-3.5', canViewTherapistCommission ? 'lg:grid-cols-5' : 'lg:grid-cols-4')}>
            <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total Service Value</span>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-xl font-extrabold text-foreground">{kwd(kpis.totalRev)} <span className="text-xs font-semibold text-muted-foreground">KWD</span></p>
              <p className="mt-1 text-[11px] text-muted-foreground">{kpis.totalSessions} sessions · {kpis.activeTherapists} therapists</p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Completed Revenue</span>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-xl font-extrabold text-emerald-600 dark:text-emerald-400">{kwd(kpis.completedRev)} <span className="text-xs font-semibold text-muted-foreground">KWD</span></p>
              <p className="mt-1 text-[11px] text-muted-foreground">{kpis.realizationPct.toFixed(1)}% realized · {kwd(kpis.pipelineRev)} pipeline</p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Treatment Hours</span>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-violet-500/10 text-violet-600">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-xl font-extrabold text-foreground">{kpis.totalHours.toFixed(1)} <span className="text-xs font-semibold text-muted-foreground">hrs</span></p>
              <p className="mt-1 text-[11px] text-muted-foreground">Avg {kpis.avgHoursPerTherapist.toFixed(1)}h / therapist</p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Yield / Hour</span>
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-amber-500/10 text-amber-600">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-xl font-extrabold text-foreground">{kwd(kpis.avgRevPerHour)} <span className="text-xs font-semibold text-muted-foreground">KWD/h</span></p>
              <p className="mt-1 text-[11px] text-muted-foreground">Avg {kwd(kpis.avgRevPerTherapist)} / therapist</p>
            </div>

            {canViewTherapistCommission && (
              <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Est. Commission</span>
                  <div className="grid h-8 w-8 place-items-center rounded-xl bg-sky-500/10 text-sky-600">
                    <Percent className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2 font-mono text-xl font-extrabold text-foreground">{kwd(kpis.estCommission)} <span className="text-xs font-semibold text-muted-foreground">KWD</span></p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {globalOverrideEnabled ? `${globalOverrideRate}% global override` : 'Individual rates'} · {kpis.reliabilityPct.toFixed(0)}% completion
                </p>
              </div>
            )}
          </div>

          {/* ── PRIMARY HORIZONTAL STACKED BAR CHART: ALL THERAPISTS BY STATUS ── */}
          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/40">
              <div>
                <h2 className="text-base font-extrabold text-foreground flex items-center gap-2">
                  <BarChart3 className="h-4.5 w-4.5 text-primary" />
                  Therapist Service Performance (By Status)
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Horizontal stacked breakdown of Completed, In Progress, Checked In, and Confirmed service value per therapist — click any status bar to view date-grouped service &amp; price breakdown
                </p>
              </div>
              <div className="inline-flex items-center rounded-xl border border-border/60 bg-muted/40 p-1">
                <button
                  type="button"
                  onClick={() => setMetricMode('revenue')}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer',
                    metricMode === 'revenue' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Service Price (KWD)
                </button>
                <button
                  type="button"
                  onClick={() => setMetricMode('sessions')}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer',
                    metricMode === 'sessions' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Session Count
                </button>
              </div>
            </div>

            {therapistMetrics.length === 0 ? (
              <div className="py-16 text-center text-sm text-muted-foreground">
                No therapist service records found for the selected filters.
              </div>
            ) : (
              <div className="mt-4 max-h-[640px] overflow-y-auto pr-2">
                <div style={{ height: `${chartHeight}px`, minHeight: 340 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={therapistMetrics}
                      layout="vertical"
                      margin={{ top: 8, right: 32, left: 16, bottom: 8 }}
                      barCategoryGap="22%"
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(148,163,184,0.22)" />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11 }}
                        tickFormatter={(v) => (metricMode === 'revenue' ? `${Number(v).toFixed(0)} KWD` : String(v))}
                      />
                      <YAxis
                        type="category"
                        dataKey="therapistFirstName"
                        width={110}
                        tick={{ fontSize: 12, fontWeight: 600 }}
                      />
                      <Tooltip content={<TherapistBarTooltip metricMode={metricMode} />} cursor={{ fill: 'rgba(148,163,184,0.12)' }} />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                      {enabledStatuses.completed && (
                        <Bar
                          dataKey={metricMode === 'revenue' ? 'completedRevenue' : 'completedSessions'}
                          name="Completed"
                          stackId="status"
                          fill={STATUS_META.completed.color}
                          radius={[0, 0, 0, 0]}
                          cursor="pointer"
                          onClick={(barData: any) => {
                            const row = (barData?.payload ?? barData) as TherapistMetrics | undefined;
                            if (row?.therapistKey) {
                              setDrilldown({ therapistKey: row.therapistKey, therapistName: row.therapistName, status: 'completed' });
                            }
                          }}
                        />
                      )}
                      {enabledStatuses.in_progress && (
                        <Bar
                          dataKey={metricMode === 'revenue' ? 'inProgressRevenue' : 'inProgressSessions'}
                          name="In Progress"
                          stackId="status"
                          fill={STATUS_META.in_progress.color}
                          cursor="pointer"
                          onClick={(barData: any) => {
                            const row = (barData?.payload ?? barData) as TherapistMetrics | undefined;
                            if (row?.therapistKey) {
                              setDrilldown({ therapistKey: row.therapistKey, therapistName: row.therapistName, status: 'in_progress' });
                            }
                          }}
                        />
                      )}
                      {enabledStatuses.checked_in && (
                        <Bar
                          dataKey={metricMode === 'revenue' ? 'checkedInRevenue' : 'checkedInSessions'}
                          name="Checked In"
                          stackId="status"
                          fill={STATUS_META.checked_in.color}
                          cursor="pointer"
                          onClick={(barData: any) => {
                            const row = (barData?.payload ?? barData) as TherapistMetrics | undefined;
                            if (row?.therapistKey) {
                              setDrilldown({ therapistKey: row.therapistKey, therapistName: row.therapistName, status: 'checked_in' });
                            }
                          }}
                        />
                      )}
                      {enabledStatuses.confirmed && (
                        <Bar
                          dataKey={metricMode === 'revenue' ? 'confirmedRevenue' : 'confirmedSessions'}
                          name="Confirmed"
                          stackId="status"
                          fill={STATUS_META.confirmed.color}
                          radius={[0, 6, 6, 0]}
                          cursor="pointer"
                          onClick={(barData: any) => {
                            const row = (barData?.payload ?? barData) as TherapistMetrics | undefined;
                            if (row?.therapistKey) {
                              setDrilldown({ therapistKey: row.therapistKey, therapistName: row.therapistName, status: 'confirmed' });
                            }
                          }}
                        />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
            </>
          )}

          {/* ── TAB 2: HR & FINANCE LEADERBOARD TABLE ── */}
          {activeTab === 'hr' && (
            <div className="rounded-2xl border border-border/60 bg-card shadow-xs overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-border/40">
                <div>
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Award className="h-4 w-4 text-primary" />
                    HR &amp; Finance Leaderboard
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Workload balance, treatment hours, yield per hour, completion reliability, and commission estimates · Team Avg: {kpis.avgHoursPerTherapist.toFixed(1)}h · {kwd(kpis.avgRevPerTherapist)} KWD
                  </p>
                </div>

                {/* Selection & Export controls */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canViewTherapistCommission && (
                    <button
                      type="button"
                      onClick={() => setShowCommissionWizard(true)}
                      disabled={eligibleCommissionTherapists.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50 shadow-xs"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Generate Service Commission Report
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleSelectAllTherapists}
                    disabled={therapistMetrics.length === 0}
                    className="rounded-xl border border-border/60 bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted/50 transition cursor-pointer disabled:opacity-50"
                  >
                    {allVisibleSelected ? 'Deselect All' : `Select All (${therapistMetrics.length})`}
                  </button>
                  {visibleSelectedSet.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedTherapists([])}
                      className="rounded-xl border border-border/60 bg-background px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (visibleSelectedSet.size > 0) {
                        const rows = therapistMetrics.filter((t) => visibleSelectedSet.has(t.therapistKey));
                        handleExportCsv(rows, '-selected');
                      } else {
                        handleExportCsv();
                      }
                    }}
                    disabled={therapistMetrics.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 transition cursor-pointer disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {visibleSelectedSet.size > 0
                      ? `Export Selected (${visibleSelectedSet.size})`
                      : 'Export All CSV'}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1000px] text-xs">
                  <thead>
                    <tr className="border-b border-border/50 bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-3 text-center w-10">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAllTherapists}
                          aria-label="Select all therapists"
                          className="h-3.5 w-3.5 rounded border-border accent-primary cursor-pointer"
                        />
                      </th>
                      <th className="px-3 py-3 text-left font-bold">#</th>
                      <th className="px-4 py-3 text-left font-bold">Therapist</th>
                      <th className="px-3 py-3 text-right font-bold text-emerald-600">Completed</th>
                      <th className="px-3 py-3 text-right font-bold">Sessions</th>
                      <th className="px-3 py-3 text-right font-bold">Hours</th>
                      <th className="px-3 py-3 text-right font-bold">Rev/Hr</th>
                      <th className="px-3 py-3 text-right font-bold">Completion</th>
                      {canViewTherapistCommission && <th className="px-3 py-3 text-right font-bold text-primary">Comm. Rate</th>}
                      {canViewTherapistCommission && <th className="px-3 py-3 text-right font-bold text-primary">Est. Comm.</th>}
                      <th className="px-4 py-3 text-center font-bold">Bookings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {therapistMetrics.length === 0 ? (
                      <tr>
                        <td colSpan={canViewTherapistCommission ? 11 : 9} className="px-4 py-12 text-center text-sm text-muted-foreground">
                          No therapist records found for the selected filters.
                        </td>
                      </tr>
                    ) : (
                      therapistMetrics.map((t, idx) => {
                        const isSelected = visibleSelectedSet.has(t.therapistKey);
                        const commInfo = getTherapistCommissionInfo(t);
                        const draftVal = draftRates[t.therapistKey];
                        const displayRateVal = draftVal !== undefined ? draftVal : String(commInfo.individualRate);
                        const isDirty = draftVal !== undefined && parseFloat(draftVal) !== commInfo.individualRate;
                        const effectiveRate = commInfo.isOverridden
                          ? commInfo.rate
                          : (!isNaN(parseFloat(displayRateVal)) ? parseFloat(displayRateVal) : commInfo.individualRate);
                        const comm = round3((t.completedRevenue * effectiveRate) / 100);
                        return (
                          <tr
                            key={t.therapistKey}
                            className={cn(
                              'hover:bg-muted/25 transition',
                              isSelected && 'bg-primary/5',
                            )}
                          >
                            <td className="px-4 py-3 text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectTherapist(t.therapistKey)}
                                aria-label={`Select ${t.therapistName}`}
                                className="h-3.5 w-3.5 rounded border-border accent-primary cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-3 font-mono text-muted-foreground">{idx + 1}</td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-foreground">{t.therapistName}</p>
                              <p className="text-[11px] text-muted-foreground">{t.branches.join(' · ') || '—'}</p>
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">{kwd(t.completedRevenue)}</td>
                            <td className="px-3 py-3 text-right font-mono">{t.totalSessions}</td>
                            <td className="px-3 py-3 text-right font-mono">{t.treatmentHours.toFixed(1)}h</td>
                            <td className="px-3 py-3 text-right font-mono">{kwd(t.revenuePerHour)}</td>
                            <td className="px-3 py-3 text-right font-mono">{t.completionRatePct.toFixed(0)}%</td>
                            {canViewTherapistCommission && (
                              <td className="px-3 py-3 text-right whitespace-nowrap">
                                {commInfo.isOverridden ? (
                                  <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-600 dark:text-amber-400">
                                    {commInfo.rate.toFixed(2)}%
                                    <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-bold">Global</span>
                                  </span>
                                ) : canUpdateTherapistCommission && commInfo.employeeId ? (
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      step={0.5}
                                      value={displayRateVal}
                                      onChange={(e) =>
                                        setDraftRates((prev) => ({ ...prev, [t.therapistKey]: e.target.value }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && isDirty) void handleSaveTherapistRate(t);
                                      }}
                                      aria-label={`Commission rate for ${t.therapistName}`}
                                      className="w-16 rounded-lg border border-border/70 bg-background px-1.5 py-0.5 text-right font-mono text-xs font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                    />
                                    <span className="text-muted-foreground font-mono">%</span>
                                    {isDirty && (
                                      <button
                                        type="button"
                                        disabled={savingRateKey === t.therapistKey}
                                        onClick={() => void handleSaveTherapistRate(t)}
                                        title="Save individual commission rate"
                                        className="rounded-md bg-primary p-1 text-primary-foreground hover:opacity-90 transition cursor-pointer disabled:opacity-50"
                                      >
                                        {savingRateKey === t.therapistKey ? (
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : (
                                          <Check className="h-3 w-3" />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="font-mono text-muted-foreground">{commInfo.individualRate.toFixed(2)}%</span>
                                )}
                              </td>
                            )}
                            {canViewTherapistCommission && (
                              <td className="px-3 py-3 text-right font-mono font-semibold text-primary whitespace-nowrap">
                                {kwd(comm)}
                              </td>
                            )}
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setDrilldown({
                                    therapistKey: t.therapistKey,
                                    therapistName: t.therapistName,
                                    status: 'completed',
                                    completedOnly: true,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-border/60 bg-background px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary hover:text-primary-foreground transition cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
      {/* ── THERAPIST STATUS DRILLDOWN MODAL ── */}
      {drilldown && drilldownData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setDrilldown(null)}
        >
          <div
            className="relative flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-border/60 px-6 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-base font-extrabold text-foreground truncate">
                    {drilldown.therapistName}
                  </h3>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                      drilldown.status === 'all'
                        ? 'bg-primary/10 text-primary border-primary/30'
                        : STATUS_META[drilldown.status].badge,
                    )}
                  >
                    {drilldown.status !== 'all' && (
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: STATUS_META[drilldown.status].color }}
                      />
                    )}
                    {drilldown.status === 'all' ? 'All Bookings' : STATUS_META[drilldown.status].label}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {fromDate || 'All'} to {toDate || today}
                  {branchFilter ? ` · ${branchFilter}` : ''}
                  {' · '}
                  {drilldownData.totalCount} {drilldownData.totalCount === 1 ? 'session' : 'sessions'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                aria-label="Close"
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Status Switcher Strip (hidden when opened from HR View button for Completed-only) */}
            {!drilldown.completedOnly && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 bg-muted/25 px-6 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDrilldown({ ...drilldown, status: 'all' })}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition cursor-pointer',
                      drilldown.status === 'all'
                        ? 'bg-primary/15 text-primary border-primary/40 ring-1 ring-inset ring-primary/30'
                        : 'border-border/60 bg-card text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span>All</span>
                    <span className="font-mono opacity-80">
                      ({drilldownData.allSummary.count} · {kwd(drilldownData.allSummary.total)})
                    </span>
                  </button>
                  {ACTIVE_STATUS_KEYS.map((st) => {
                    const active = drilldown.status === st;
                    const stat = drilldownData.statusSummary[st];
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setDrilldown({ ...drilldown, status: st })}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition cursor-pointer',
                          active
                            ? STATUS_META[st].badge + ' ring-1 ring-inset ring-current/30'
                            : 'border-border/60 bg-card text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: STATUS_META[st].color }}
                        />
                        <span>{STATUS_META[st].label}</span>
                        <span className="font-mono opacity-80">
                          ({stat.count} · {kwd(stat.total)})
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs font-mono font-extrabold text-primary">
                  Total: {kwd(drilldownData.grandTotal)} {drilldownData.currency}
                </div>
              </div>
            )}

            {/* Price Breakdown Summary Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-b border-border/50 bg-background/60 px-6 py-3 text-xs">
              <div className="rounded-xl border border-border/50 bg-card px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Services</p>
                <p className="mt-0.5 font-mono font-bold text-foreground">
                  {kwd(drilldownData.grandServicesTotal)} {drilldownData.currency}
                </p>
              </div>
              <div className="rounded-xl border border-border/50 bg-card px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Add-ons</p>
                <p className="mt-0.5 font-mono font-bold text-foreground">
                  {kwd(drilldownData.grandAddonsTotal)} {drilldownData.currency}
                </p>
              </div>
              <div className="rounded-xl border border-border/50 bg-card px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Extra Time</p>
                <p className="mt-0.5 font-mono font-bold text-foreground">
                  {kwd(drilldownData.grandExtraTotal)} {drilldownData.currency}
                </p>
              </div>
              <div className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Grand Total</p>
                <p className="mt-0.5 font-mono font-extrabold text-primary">
                  {kwd(drilldownData.grandTotal)} {drilldownData.currency}
                </p>
              </div>
            </div>

            {/* Date-Grouped Services List */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {drilldownData.dateGroups.length === 0 ? (
                <div className="py-14 text-center text-sm text-muted-foreground">
                  No {drilldown.status === 'all' ? '' : `${STATUS_META[drilldown.status].label.toLowerCase()} `}services found for {drilldown.therapistName} in this period.
                </div>
              ) : (
                drilldownData.dateGroups.map((group) => (
                  <div
                    key={group.dateIso}
                    className="overflow-hidden rounded-xl border border-border/60 bg-background/40"
                  >
                    {/* Date Group Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-muted/40 px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <CalendarDays className="h-3.5 w-3.5 text-primary" />
                        <span className="text-xs font-extrabold text-foreground">
                          {fmtDateHeading(group.dateIso)}
                        </span>
                        <span className="rounded-full bg-background px-2 py-0.5 text-[10px] font-bold text-muted-foreground border border-border/50">
                          {group.items.length} {group.items.length === 1 ? 'service' : 'services'}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-extrabold text-foreground">
                        {kwd(group.dayTotal)} {drilldownData.currency}
                      </span>
                    </div>

                    {/* Services Table for Date */}
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[660px] text-xs">
                        <thead>
                          <tr className="border-b border-border/40 text-[10px] uppercase tracking-wider text-muted-foreground">
                            <th className="px-4 py-2 text-left font-bold">Booking / Time</th>
                            <th className="px-3 py-2 text-left font-bold">Service (incl. Add-ons &amp; Extra Time)</th>
                            <th className="px-3 py-2 text-right font-bold">Service</th>
                            <th className="px-3 py-2 text-right font-bold">Add-ons</th>
                            <th className="px-3 py-2 text-right font-bold">Extra</th>
                            <th className="px-4 py-2 text-right font-bold">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/35">
                          {group.items.map((item, i) => (
                            <tr key={`${item.bookingId}-${i}`} className="hover:bg-muted/20 transition">
                              <td className="px-4 py-2.5 align-top whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <p className="font-mono font-bold text-foreground">{item.bookingNumber}</p>
                                  {drilldown.status === 'all' && ACTIVE_STATUS_KEYS.includes(item.status as ActiveStatusKey) && (
                                    <span
                                      className={cn(
                                        'rounded-full border px-1.5 py-0.5 text-[9px] font-bold',
                                        STATUS_META[item.status as ActiveStatusKey].badge,
                                      )}
                                    >
                                      {STATUS_META[item.status as ActiveStatusKey].label}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                  {item.timeDisplay} · {item.branchName}
                                </p>
                              </td>
                              <td className="px-3 py-2.5 align-top">
                                <p className="font-semibold text-foreground leading-snug">{item.serviceName}</p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                                  <span>{item.durationMinutes} min</span>
                                  {item.isPackage && (
                                    <span className="rounded bg-primary/10 px-1.5 py-0.5 font-bold text-primary">
                                      Package
                                    </span>
                                  )}
                                  {item.paymentType === 'voucher' && (
                                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-bold text-sky-700 dark:text-sky-300">
                                      Voucher
                                    </span>
                                  )}
                                  {item.addonNames.length > 0 && (
                                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                      Add-ons: {item.addonNames.join(', ')}
                                    </span>
                                  )}
                                  {(item.extraMinutes > 0 || item.extraMinutesPrice > 0) && (
                                    <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-semibold text-violet-700 dark:text-violet-300">
                                      {item.extraMinutes > 0 ? `+${item.extraMinutes}m extra` : '+ Extra time'}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 align-top text-right font-mono text-foreground whitespace-nowrap">
                                {kwd(item.servicesPrice)}
                              </td>
                              <td className="px-3 py-2.5 align-top text-right font-mono text-muted-foreground whitespace-nowrap">
                                {item.addonsPrice > 0 ? kwd(item.addonsPrice) : '—'}
                              </td>
                              <td className="px-3 py-2.5 align-top text-right font-mono text-muted-foreground whitespace-nowrap">
                                {item.extraMinutesPrice > 0 ? kwd(item.extraMinutesPrice) : '—'}
                              </td>
                              <td className="px-4 py-2.5 align-top text-right font-mono font-extrabold text-foreground whitespace-nowrap">
                                {kwd(item.price)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {showCommissionWizard && (
        <TherapistCommissionWizard
          bookings={filteredBookingsForCommission}
          fromDate={fromDate}
          toDate={toDate}
          eligibleTherapists={eligibleCommissionTherapists}
          onClose={() => setShowCommissionWizard(false)}
        />
      )}
    </DashboardShell>
  );
}
