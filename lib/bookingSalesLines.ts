/**
 * Shared booking → sales line item expansion (used by Booking Sales Report and
 * the Therapist Service Commission wizard) so both always produce identical line items.
 */
import type { Booking } from '@/components/bookings/BookingDetailPopup';
import { normalizeBranchName } from '@/lib/branches';

export type ItemCategoryKey = 'spa' | 'voucher' | 'course';
export type PaymentTypeKey = 'gift_voucher' | 'service';

export interface SalesLineRow {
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
  therapistFullName?: string;   // Best-effort full therapist name resolved from the booking (for commission matching)
}

export const TZ = 'Asia/Kuwait';

export const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? 0));
  return isNaN(n) ? 0 : n;
};

export const dateKey = (raw: string | null | undefined): string => {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s) && !/[TZ+]/.test(s.slice(10))) return s.slice(0, 10);
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T'));
  return isNaN(d.getTime()) ? s.slice(0, 10) : d.toLocaleDateString('en-CA', { timeZone: TZ });
};

/** Formats YYYY-MM-DD as "MM/DD/YYYY" */
export const fmtSlashDate = (iso: string): string => {
  if (!iso || iso.length < 10) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${m}/${d}/${y}`;
};

export function classifyBooking(b: Booking): { itemCategory: ItemCategoryKey; itemLabel: 'Spa' | 'Voucher' | 'Course'; paymentType: PaymentTypeKey } {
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

export function extractTherapistList(b: Booking, raw: Record<string, any>): string[] {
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

export function toTherapistFirstName(val: unknown): string {
  const s = String(val ?? '').trim();
  if (!s || s === '—') return '';
  return s.split(/\s+/)[0] || '';
}

export function extractObjTherapistFirstName(obj: any): string {
  if (!obj || typeof obj !== 'object') return '';
  return toTherapistFirstName(
    obj.first_name || obj.full_name || obj.name || obj.therapist_name,
  );
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function expandCompletedBookings(bookings: Booking[]): SalesLineRow[] {
  const rows: SalesLineRow[] = [];
  const seenBookingIds = new Set<string>();

  for (const b of bookings) {
    const bIdKey = String(b.id ?? '').trim();
    if (bIdKey) {
      if (seenBookingIds.has(bIdKey)) continue;
      seenBookingIds.add(bIdKey);
    }
    if (String(b.status ?? '').toLowerCase().trim() !== 'completed') continue;
    const payStatus = String(b.payment_status ?? (b.raw as Record<string, any> | undefined)?.payment_status ?? '').toLowerCase().trim();
    if (payStatus !== 'success') continue;

    const raw = (b.raw ?? {}) as Record<string, any>;
    const completedAtRaw = raw.completed_at || (b as any).completed_at || null;
    const dIso = completedAtRaw ? dateKey(String(completedAtRaw)) : '';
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

    // Map therapist first name → full name for this booking (commission matching)
    const fullNameByFirst = new Map<string, string>();
    const registerFullName = (rawName: unknown, obj?: any) => {
      const candidates = [rawName, obj?.full_name, obj?.name, obj?.therapist_name];
      for (const cand of candidates) {
        const s = String(cand ?? '').trim().replace(/\s+\.+$/, '').trim();
        if (!s || s === '—') continue;
        const first = s.split(/\s+/)[0].toLowerCase();
        const existing = fullNameByFirst.get(first);
        if (!existing || s.length > existing.length) fullNameByFirst.set(first, s);
      }
    };
    for (const e of Array.isArray(raw.completed_therapist_services) ? raw.completed_therapist_services : []) {
      registerFullName(e?.therapist_name, e?.therapist_data);
    }
    for (const s of sessionsArr) {
      registerFullName(s?.therapist_name, s?.therapist_data);
      registerFullName(s?.secondary_therapist_name, s?.secondary_therapist_data);
      registerFullName(s?.tertiary_therapist_name, s?.tertiary_therapist_data);
    }
    registerFullName(b.therapist_name, raw.therapist_data);
    registerFullName(raw.secondary_therapist_name, raw.secondary_therapist_data);
    registerFullName(raw.tertiary_therapist_name, raw.tertiary_therapist_data);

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
        therapistFullName: thArr.length > 0 ? (fullNameByFirst.get(thArr[0].toLowerCase()) || thArr[0]) : '',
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
