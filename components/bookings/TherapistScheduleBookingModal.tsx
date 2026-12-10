'use client';
// Dedicated booking popup for the Therapist Schedule page.
// Title: "New Therapist Schedule Booking" — Ush Spa company brand theme.
// Therapist is pre-selected from the clicked slot (editable if needed).

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  CalendarDays, CheckCircle2, Clock, AlertCircle, X,
  Timer, Loader2, Scissors, Package, User, Phone, Mail,
  DollarSign, FileText, ChevronLeft, ChevronRight, CalendarCheck,
  LayoutGrid, Crown, Heart, Sparkles, Layers, Store, UserPlus,
  CreditCard, Hash, Fingerprint, Calendar, Building2, Wallet,
  Receipt, Printer, Link2, Trash2, Plus, Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { PaymentLinkPanel } from '@/components/payments/PaymentLinkPanel';
import { CreateCustomerModal, type CreatedCustomer } from './CreateCustomerModal';
import { PaymentReferenceModal } from './PaymentReferenceModal';
import { BookingReceiptModal } from './BookingReceiptModal';
import { MakePaymentModal } from './MakePaymentModal';
import { authedFetch } from '@/lib/authedFetch';
import { MultiSelectDrop } from './MultiSelectDrop';
import { exceedsMaxDuration, maxDurationMessage } from '@/lib/booking-duration';
import { useAppSelector } from '@/store/hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { DiscountControl } from '@/components/bookings/DiscountControl';
import { BookingErrorAlertModal, formatBookingErrorMessage } from '@/components/bookings/BookingErrorAlertModal';
import { validateDiscountInput } from '@/lib/discount';
import { checkBookingCancellationEligibility } from '@/lib/cancellation-policy';
import { buildAppointmentWindow, nowWithTimezone, toZonedIsoFromLocal } from '@/lib/datetime';

export type PaymentProviderOption = 'PaymentLink' | 'Deema' | 'KNET Card' | 'Boubyan Link' | 'Other';

export interface PaymentProviderConfig {
  id: PaymentProviderOption;
  label: string;
  badge: string;
  desc: string;
}

export const PAYMENT_PROVIDERS: PaymentProviderConfig[] = [
  { id: 'PaymentLink',  label: 'MyFatoorah PaymentLink', badge: 'Direct Link',    desc: 'SMS / WhatsApp link' },
  { id: 'Deema',        label: 'Deema',                  badge: 'Installments',   desc: 'BNPL payment split' },
  { id: 'KNET Card',    label: 'KNET Card',              badge: 'POS Terminal',   desc: 'In-branch card machine' },
  { id: 'Boubyan Link', label: 'Boubyan Link',           badge: 'Boubyan Link',   desc: 'Pay via Boubyan Link & enter reference number' },
];

// ── Types ──────────────────────────────────────────────────────────────────────

interface ApiService {
  id: string;
  name: string;
  duration_minutes?: number;
  base_price?: string | number;
  arrangement_price?: string | number;
  price_for_extra_minutes?: string | number;
  extra_minutes?: number;
  category?: string;
  add_ons?: ApiAddOn[];
  is_packaged_services?: boolean | string | number;
  image?: string | null;
  image1?: string | null;
  thumbnail?: string | null;
  photo_url?: string | null;
  [key: string]: unknown;
}

function getServiceImageUrl(s?: ApiService | null): string | null {
  if (!s) return null;
  const raw = (s.image || s.image1 || (s as any).thumbnail || (s as any).photo_url) as string | null | undefined;
  if (!raw || typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  const base = (process.env.NEXT_PUBLIC_API_BASE_URL || '').replace(/\/+$/, '');
  if (base) {
    return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
  }
  return trimmed;
}

interface ApiAddOn {
  id: string;
  name: string;
  price?: string | number;
  duration_minutes?: number;
}

interface ApiArrangement {
  id: string;
  name: string;
  arrangement_type?: string;
  capacity?: number;
  arrangement_price?: string | number;
  base_price?: string | number;
  is_active?: boolean;
  image?: string | null;
  photo_url?: string | null;
  thumbnail?: string | null;
}

const ARRANGEMENT_CFG: Record<string, {
  label: string;
  Icon: React.ElementType;
  gradient: string;
  iconColor: string;
}> = {
  open_area:     { label: 'Open Area',     Icon: LayoutGrid, gradient: 'from-sky-400    via-cyan-500   to-blue-600',   iconColor: 'text-sky-200' },
  vip_suite:     { label: 'VIP Suite',     Icon: Crown,      gradient: 'from-amber-400  via-yellow-500 to-orange-600', iconColor: 'text-amber-200' },
  couple_room:   { label: 'Couple Room',   Icon: Heart,      gradient: 'from-rose-400   via-pink-500   to-fuchsia-600',iconColor: 'text-rose-200' },
  double_room:   { label: 'Double Room',   Icon: Heart,      gradient: 'from-pink-400   via-rose-500   to-red-600',    iconColor: 'text-pink-200' },
  single_room:   { label: 'Single Room',   Icon: Sparkles,   gradient: 'from-violet-400 via-purple-500  to-indigo-600', iconColor: 'text-violet-200' },
  private_suite: { label: 'Private Suite', Icon: Layers,     gradient: 'from-teal-400   via-emerald-500 to-green-600', iconColor: 'text-teal-200' },
  other:         { label: 'Arrangement',   Icon: Store,      gradient: 'from-slate-400  via-gray-500   to-zinc-600',   iconColor: 'text-slate-200' },
};
function getArrCfg(type?: string) { return ARRANGEMENT_CFG[type ?? 'other'] ?? ARRANGEMENT_CFG.other; }

/** Returns true when an arrangement type requires two therapists. */
function isDoubleOccupancy(type?: string): boolean {
  return type === 'couple_room' || type === 'double_room';
}

interface ApiTherapist {
  id: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  avatar?: string;
  photo_url?: string;
  specialties?: { id: string; name: string }[];
  specialization?: string;
}

interface ApiCustomer {
  id: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  phone_number?: string;
  email?: string;
  avatar?: string;
}

// ── Props ──────────────────────────────────────────────────────────────────────

export interface TherapistScheduleBookingProps {
  token: string;
  timeSlot: string;
  date: string;
  branchId: string;
  branchName: string;
  therapistId: string;
  therapistName: string;
  therapistPhoto?: string | null;
  /** Max contiguous free minutes from `timeSlot` (frontend validation of total duration). */
  maxDurationMinutes?: number;
  onClose: () => void;
  onSuccess: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function fmt(v: string | number | undefined | null): string {
  if (v === undefined || v === null || v === '') return '0.000';
  const n = parseFloat(String(v));
  return isNaN(n) ? '0.000' : n.toFixed(3);
}

function toHHMM(slot: string): string {
  const parts = slot.trim().split(' ');
  const [hStr, mStr] = parts[0].split(':');
  const ampm = parts[1] ?? '';
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (ampm === 'AM' && h === 12) h = 0;
  if (ampm === 'PM' && h !== 12) h += 12;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function FLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
      {children}
    </p>
  );
}

interface DropProps<T> {
  value: string;
  placeholder: string;
  loading?: boolean;
  items: T[];
  getKey?: (item: T, index?: number) => string | number;
  isSelected: (item: T) => boolean;
  selectedItem?: T | null;
  icon?: React.ElementType;
  getImageUrl?: (item: T) => string | null | undefined;
  onSearch: (q: string) => void;
  onSelect: (item: T) => void;
  onClear: () => void;
  renderItem: (item: T) => React.ReactNode;
}

function SearchDrop<T>({
  value, placeholder, loading, items, getKey, isSelected, selectedItem,
  icon: Icon, getImageUrl, onSearch, onSelect, onClear, renderItem,
}: DropProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const sel = selectedItem != null;
  const selImg = sel && getImageUrl ? getImageUrl(selectedItem) : null;

  return (
    <div ref={ref} className="relative">
      <div className="relative flex items-center">
        {sel && selImg ? (
          <div className="pointer-events-none absolute left-2.5 z-10 h-6 w-6 shrink-0 overflow-hidden rounded-md border border-border/60 bg-muted/20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selImg}
              alt=""
              className="h-full w-full object-cover"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </div>
        ) : Icon ? (
          <div className="pointer-events-none absolute left-3 z-10 grid h-5 w-5 place-items-center text-muted-foreground">
            <Icon className="h-3.5 w-3.5" />
          </div>
        ) : null}
        <input
          value={sel ? (value || '— selected —') : value}
          onChange={(e) => { onSearch(e.target.value); setOpen(true); }}
          onFocus={() => { if (!sel) setOpen(true); }}
          placeholder={sel ? (value || '— selected —') : placeholder}
          readOnly={sel}
          className={cn(
            'h-10 w-full rounded-xl border border-border bg-muted/30 pr-8 text-sm outline-none transition',
            'focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/50',
            (Icon || (sel && selImg)) ? 'pl-9' : 'pl-3',
            sel ? 'font-medium text-foreground cursor-default bg-emerald-500/5 border-emerald-500/30' : '',
          )}
        />
        {loading && (
          <Loader2 className="pointer-events-none absolute right-3 h-3.5 w-3.5 animate-spin text-muted-foreground" />
        )}
        {sel && (
          <button type="button" onClick={onClear}
            className="absolute right-2.5 grid h-5 w-5 place-items-center rounded-full bg-muted/80 text-muted-foreground hover:bg-muted transition">
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
      {open && !sel && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1.5 max-h-52 overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl">
          {items.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted-foreground italic">
              {loading ? 'Loading…' : 'No results'}
            </p>
          ) : (
            (() => {
              const seenKeys = new Set<string>();
              return items.map((item, idx) => {
                const keyCandidate = getKey ? getKey(item, idx) : undefined;
                const rawKey = keyCandidate ?? (item as Record<string, unknown>)?.id ?? (item as Record<string, unknown>)?.pk ?? (item as Record<string, unknown>)?.uuid;
                let itemKey = (rawKey != null && rawKey !== '') ? String(rawKey) : `item-${idx}`;
                if (seenKeys.has(itemKey)) {
                  itemKey = `${itemKey}-${idx}`;
                }
                seenKeys.add(itemKey);
                return (
                  <div
                    key={itemKey}
                    onClick={() => { onSelect(item); setOpen(false); }}
                    className={cn('cursor-pointer transition hover:bg-muted/60', isSelected(item) && 'bg-primary/5')}
                  >
                    {renderItem(item)}
                  </div>
                );
              });
            })()
          )}
        </div>
      )}
    </div>
  );
}

type Step = 1 | 2 | 3 | 4 | 5;

interface PaymentForm {
  invoice_id: string;
  transaction_date: string;
  total_amount: string;
  trace_id: string;
  reference_id: string;
  received_by: string;
}

interface Form {
  serviceId: string;          // primary (first selected) service
  serviceIds: string[];       // all selected services (ordered)
  serviceSearch: string;
  therapistId: string;
  therapistSearch: string;
  /** Second therapist for couple_room / double_room arrangements */
  secondaryTherapistId: string;
  secondaryTherapistSearch: string;
  customerId: string;
  customerSearch: string;
  addonIds: string[];           // service add-ons
  arrangementAddonIds: string[];// arrangement-specific add-ons
  extraMinutes: number;
  notes: string;
  arrangementId: string;
  arrangementName: string;
  arrangementType: string;
  allowSingleTherapist?: boolean;
}

// ── Main Modal ─────────────────────────────────────────────────────────────────

export function TherapistScheduleBookingModal({
  token, timeSlot, date, branchId, branchName,
  therapistId, therapistName, therapistPhoto,
  maxDurationMinutes: maxDuration,
  onClose, onSuccess,
}: TherapistScheduleBookingProps) {
  const rawToken = token || (typeof window !== 'undefined' ? localStorage.getItem('ush_access_token') ?? '' : '');
  const cleanToken = rawToken.replace(/^(Bearer\s+)+/i, '').trim();
  const authHeader = cleanToken ? `Bearer ${cleanToken}` : '';

  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<Form>({
    serviceId: '', serviceIds: [], serviceSearch: '',
    therapistId, therapistSearch: therapistName,
    secondaryTherapistId: '', secondaryTherapistSearch: '',
    customerId: '', customerSearch: '',
    addonIds: [], arrangementAddonIds: [], extraMinutes: 0, notes: '',
    arrangementId: '', arrangementName: '', arrangementType: '',
    allowSingleTherapist: false,
  });

  /** True when the currently selected arrangement type requires two therapists. */
  const needsDualTherapist = isDoubleOccupancy(form.arrangementType);
  const [discount, setDiscount] = useState<string>('');
  const [discountRequestedBy, setDiscountRequestedBy] = useState<string>('');
  const [submitting,  setSubmitting]  = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [paymentOption, setPaymentOption] = useState<'pay_on_branch' | 'pay_now'>('pay_on_branch');
  const [showMakePayment, setShowMakePayment] = useState(false);
  const [createdBookingInfo, setCreatedBookingInfo] = useState<{
    id: string;
    bookingNumber?: string;
    invoiceId?: string;
    invoiceNumber?: string;
    amount: string;
    customerName?: string;
    customerPhone?: string;
  } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'completed' | 'on_branch' | 'payment_link'>('on_branch');
  const [paymentProvider, setPaymentProvider] = useState<PaymentProviderOption | null>(null);
  const [transactionRefId, setTransactionRefId] = useState<string>('');
  const [invoiceId, setInvoiceId]               = useState<string>('');
  const [receiptImage, setReceiptImage]         = useState<string | null>(null);
  const [receiptNotes, setReceiptNotes]         = useState<string>('');
  const [showPaymentRefModal, setShowPaymentRefModal] = useState<boolean>(false);
  const [showReceiptModal, setShowReceiptModal]       = useState<boolean>(false);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [bookingResult,          setBookingResult]          = useState<Record<string, any> | null>(null);
  const [bookingId,              setBookingId]              = useState('');
  const [confirmingPayment,      setConfirmingPayment]      = useState(false);
  const [confirmPaymentError,    setConfirmPaymentError]    = useState<string | null>(null);
  const [confirmPaymentSuccess,  setConfirmPaymentSuccess]  = useState(false);
  const [paymentForm, setPaymentForm] = useState<PaymentForm>({
    invoice_id: '', transaction_date: '', total_amount: '',
    trace_id: '', reference_id: '', received_by: '',
  });

  // Cancel booking state
  const [cancellingBooking,  setCancellingBooking]  = useState(false);
  const [cancelBookingError, setCancelBookingError] = useState<string | null>(null);
  const [cancelBookingDone,  setCancelBookingDone]  = useState(false);

  const user = useAppSelector((s) => s.auth.user);
  const roleInfo = useAppSelector((s) => s.auth.roleInfo);
  const cancellationEligibility = checkBookingCancellationEligibility(
    bookingResult || { appointment_date: date, appointment_time: timeSlot },
    roleInfo,
    user
  );
  const canCancel = cancellationEligibility.canCancel;
  const { canApplyDiscount: allowDiscount } = usePermissions();

  const [snapTherapistName, setSnapTherapistName] = useState('');
  const [snapTherapistImg,  setSnapTherapistImg]  = useState('');
  const [snapCustomerName,  setSnapCustomerName]  = useState('');
  const [snapCustomerImg,   setSnapCustomerImg]   = useState('');
  const [snapCustomerPhone, setSnapCustomerPhone] = useState('');

  const [services,              setServices]              = useState<ApiService[]>([]);
  const [servicesLoading,       setServicesLoading]       = useState(false);
  const [arrangements,          setArrangements]          = useState<ApiArrangement[]>([]);
  const [arrangementsLoading,   setArrangementsLoading]   = useState(false);
  const [arrangementAddons,     setArrangementAddons]     = useState<ApiAddOn[]>([]);
  const [arrAddonsLoading,      setArrAddonsLoading]      = useState(false);
  const [therapists,            setTherapists]            = useState<ApiTherapist[]>([]);
  const [therapistsLoading,     setTherapistsLoading]     = useState(false);
  const [customers,             setCustomers]             = useState<ApiCustomer[]>([]);
  const [customersLoading,      setCustomersLoading]      = useState(false);
  const [customerQuery,         setCustomerQuery]         = useState('');
  const [showCreateCustomer,    setShowCreateCustomer]    = useState(false);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  // Services bookable together in the chosen room (null = unknown / loading)
  const [arrangementServices, setArrangementServices] = useState<ApiService[] | null>(null);

  // Load therapist-specific services
  useEffect(() => {
    setServicesLoading(true);
    authedFetch(`/api/v1/therapists/${therapistId}/services/`, { headers: authHeader ? { Authorization: authHeader } : undefined })
      .then(r => r.json())
      .then(d => { const list = Array.isArray(d) ? d : (d.data ?? d.results ?? []); setServices(list); })
      .catch(() => setServices([]))
      .finally(() => setServicesLoading(false));
  }, [therapistId, authHeader]);

  // Load arrangements when a service is selected
  useEffect(() => {
    if (!form.serviceId || !branchId) { setArrangements([]); return; }
    setArrangementsLoading(true);
    const qs = new URLSearchParams({ branch_id: branchId });
    // Reset arrangement + arrangement addons when service changes
    setForm(p => ({ ...p, arrangementId: '', arrangementName: '', arrangementType: '', arrangementAddonIds: [] }));
    setArrangementAddons([]);
    authedFetch(`/api/v1/services/${form.serviceId}/arrangements/?${qs}`, { headers: authHeader ? { Authorization: authHeader } : undefined })
      .then(r => r.json())
      .then(d => {
        const list: ApiArrangement[] = (Array.isArray(d) ? d : (d.data ?? d.results ?? [])).filter((a: ApiArrangement) => a.is_active !== false);
        setArrangements(list);
        // Auto-select the first arrangement
        if (list.length > 0) {
          const first = list[0];
          setForm(p => ({
            ...p,
            arrangementId:   first.id,
            arrangementName: first.name,
            arrangementType: first.arrangement_type ?? '',
          }));
        }
      })
      .catch(() => setArrangements([]))
      .finally(() => setArrangementsLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.serviceId, branchId, authHeader]);

  // Load the services offered in the chosen arrangement (additional services must all fit the same room)
  useEffect(() => {
    if (!form.arrangementId) { setArrangementServices(null); return; }
    let cancelled = false;
    setArrangementServices(null);
    authedFetch(`/api/v1/service-arrangements/${form.arrangementId}/services`, { headers: authHeader ? { Authorization: authHeader } : undefined })
      .then(r => r.json())
      .then(d => { if (!cancelled) setArrangementServices(Array.isArray(d) ? d : (d.data ?? d.results ?? [])); })
      .catch(() => { if (!cancelled) setArrangementServices([]); });
    return () => { cancelled = true; };
  }, [form.arrangementId, authHeader]);

  // Load arrangement add-ons when an arrangement is selected
  useEffect(() => {
    if (!form.arrangementId) { setArrangementAddons([]); return; }
    setArrAddonsLoading(true);
    authedFetch(`/api/v1/service-arrangements/${form.arrangementId}/addons/`, { headers: authHeader ? { Authorization: authHeader } : undefined })
      .then(r => r.json())
      .then(d => { const list = Array.isArray(d) ? d : (d.data ?? d.results ?? []); setArrangementAddons(list); })
      .catch(() => setArrangementAddons([]))
      .finally(() => setArrAddonsLoading(false));
    // Clear arrangement addon selections when arrangement changes
    setForm(p => ({ ...p, arrangementAddonIds: [] }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.arrangementId, authHeader]);

  // Derived pricing (need before therapist effect for duration)
  const selectedServices  = useMemo(
    () => form.serviceIds.map(id => services.find(s => s.id === id)).filter((s): s is ApiService => Boolean(s)),
    [services, form.serviceIds],
  );
  const selectedService   = selectedServices[0] ?? null;
  const arrangementServiceIdSet = useMemo(
    () => new Set((arrangementServices ?? []).map(s => String(s.id))),
    [arrangementServices],
  );
  const selectedTherapist          = useMemo(() => therapists.find(t => t.id === form.therapistId)          ?? null, [therapists, form.therapistId]);
  const selectedSecondaryTherapist = useMemo(() => therapists.find(t => t.id === form.secondaryTherapistId) ?? null, [therapists, form.secondaryTherapistId]);
  const selectedCustomer  = useMemo(() => {
    if (!form.customerId) return null;
    return customers.find(c => String(c.id ?? (c as any).customer_id ?? (c as any).pk ?? '') === String(form.customerId)) ?? null;
  }, [customers, form.customerId]);

  const filteredServices   = useMemo(() =>
    form.serviceSearch ? services.filter(s => s.name.toLowerCase().includes(form.serviceSearch.toLowerCase())) : services,
    [services, form.serviceSearch]);

  const filteredTherapists = useMemo(() =>
    form.therapistSearch ? therapists.filter(t => {
      const name = (t.full_name ?? [t.first_name, t.last_name].filter(Boolean).join(' ')).toLowerCase();
      return name.includes(form.therapistSearch.toLowerCase());
    }) : therapists,
    [therapists, form.therapistSearch]);

  // Therapists eligible for the secondary slot: exclude the one already chosen as primary
  const secondaryTherapistPool = useMemo(() =>
    therapists.filter(t => t.id !== form.therapistId),
    [therapists, form.therapistId]);

  const filteredSecondaryTherapists = useMemo(() =>
    form.secondaryTherapistSearch ? secondaryTherapistPool.filter(t => {
      const name = (t.full_name ?? [t.first_name, t.last_name].filter(Boolean).join(' ')).toLowerCase();
      return name.includes(form.secondaryTherapistSearch.toLowerCase());
    }) : secondaryTherapistPool,
    [secondaryTherapistPool, form.secondaryTherapistSearch]);



  const isPackagedService = Boolean(
    selectedService?.is_packaged_services === true ||
    String(selectedService?.is_packaged_services).toLowerCase() === 'true' ||
    (selectedService as any)?.is_packaged === true ||
    String((selectedService as any)?.is_packaged).toLowerCase() === 'true'
  );

  // Union (de-duplicated) of the add-ons of every selected, non-packaged service
  const serviceAddons     = useMemo(() => {
    const seen = new Set<string>();
    const out: NonNullable<ApiService['add_ons']> = [];
    selectedServices.forEach((sv, i) => {
      const pkg = i === 0 ? isPackagedService : Boolean(
        sv.is_packaged_services === true || String(sv.is_packaged_services).toLowerCase() === 'true' ||
        (sv as any).is_packaged === true || String((sv as any).is_packaged).toLowerCase() === 'true');
      if (pkg) return;
      (sv.add_ons ?? []).forEach(a => { if (!seen.has(a.id)) { seen.add(a.id); out.push(a); } });
    });
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedServices, isPackagedService]);
  // Pricing: if an arrangement is selected and has arrangement_price, use it; otherwise fall back to service price
  const selectedArrangement = useMemo(
    () => arrangements.find(a => a.id === form.arrangementId) ?? null,
    [arrangements, form.arrangementId],
  );
  const arrPrice = selectedArrangement?.arrangement_price != null
    ? parseFloat(String(selectedArrangement.arrangement_price)) || 0
    : null;
  const primaryPrice = arrPrice !== null
    ? arrPrice
    : (parseFloat(String(selectedService?.arrangement_price ?? selectedService?.base_price ?? '0')) || 0);
  /** Effective price of one selected service (primary uses the chosen arrangement's price). */
  const priceOfService = (sv: ApiService, idx: number): number => {
    if (idx === 0) return primaryPrice;
    const fromRoom = arrangementServices?.find(x => String(x.id) === String(sv.id));
    return parseFloat(String(fromRoom?.arrangement_price ?? sv.arrangement_price ?? sv.base_price ?? '0')) || 0;
  };
  const servicePrice = selectedServices.reduce((sum, sv, i) => sum + priceOfService(sv, i), 0);
  const showRoomAddonsSection = Boolean(form.arrangementId && !isPackagedService && arrangementAddons.length > 0);
  const visibleServiceAddons = useMemo(() => {
    if (!showRoomAddonsSection) return serviceAddons;
    const arrIds = new Set(arrangementAddons.map(a => String(a.id)));
    return serviceAddons.filter(a => !arrIds.has(String(a.id)));
  }, [serviceAddons, arrangementAddons, showRoomAddonsSection]);
  // Merge service add-ons + arrangement add-ons into one de-duplicated total
  const selectedAddons         = isPackagedService ? [] : visibleServiceAddons.filter(a => form.addonIds.includes(a.id));
  const selectedArrAddons      = isPackagedService ? [] : arrangementAddons.filter(a => form.arrangementAddonIds.includes(a.id));
  const allSelectedAddons      = useMemo(() => {
    const seen = new Set<string>();
    return [...selectedArrAddons, ...selectedAddons].filter(a => {
      const k = String(a.id);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [selectedArrAddons, selectedAddons]);
  const addonTotal             = allSelectedAddons.reduce((s, a) => s + (parseFloat(String(a.price ?? '0')) || 0), 0);
  const addonDuration          = allSelectedAddons.reduce((s, a) => s + (a.duration_minutes ?? 0), 0);
  const extraMinutesUnit  = selectedService?.extra_minutes ?? 0;
  const extraPricePerUnit = parseFloat(String(selectedService?.price_for_extra_minutes ?? '0')) || 0;
  const baseDuration      = selectedServices.reduce((sum, sv) => sum + (sv.duration_minutes ?? 60), 0) || 60;

  // Extra time is offered only when the service defines both extra_minutes and
  // price_for_extra_minutes (> 0). Price = (mins / extra_minutes) * price_for_extra_minutes.
  const hasExtraTime = (Number(extraMinutesUnit) || 0) > 0 && extraPricePerUnit > 0;
  const calcExtraPrice = (mins: number) => {
    if (mins <= 0 || !hasExtraTime) return 0;
    return (mins / Number(extraMinutesUnit)) * extraPricePerUnit;
  };

  const extraMinutesPrice = calcExtraPrice(form.extraMinutes);
  const subtotalPrice     = servicePrice + addonTotal + extraMinutesPrice;
  const discountAmount    = allowDiscount && discountRequestedBy.trim() ? Math.max(0, parseFloat(discount) || 0) : 0;
  const discountValidation = validateDiscountInput(subtotalPrice, discountAmount, discountRequestedBy);
  const totalPrice        = Math.max(0, subtotalPrice - (discountValidation.valid ? discountAmount : 0));
  const totalDuration     = (selectedService ? baseDuration : 0) + addonDuration + form.extraMinutes;
  const extraOptions      = [0, 30, 60] as const;

  // ── Duration validation against the therapist's free time ───────────────────
  const durationExceeded = exceedsMaxDuration(totalDuration, maxDuration);
  const durationMsg      = typeof maxDuration === 'number' ? maxDurationMessage(maxDuration) : '';
  /** Reason an unselected service can't be added (different room, or would overflow the free time) */
  const serviceDisabledReason = (svc: ApiService): string | null => {
    // A package must be booked on its own: never combined with other services or packages
    const _isPkg = (x: ApiService) => x.is_packaged_services === true || String(x.is_packaged_services).toLowerCase() === 'true';
    if (!selectedServices.some(x => x.id === svc.id)) {
      if (_isPkg(svc) && selectedServices.length > 0) return 'A package must be booked on its own';
      if (!_isPkg(svc) && selectedServices.some(_isPkg)) return 'Not available while a package is selected';
    }
    if (selectedServices.length > 0) {
      if (!form.arrangementId || arrangementServices === null) return 'Loading room services\u2026';
      if (!arrangementServiceIdSet.has(String(svc.id))) return 'Not available in the selected room';
    }
    if (typeof maxDuration !== 'number') return null;
    const added = svc.duration_minutes ?? 60;
    const base  = selectedServices.length === 0 ? 0 : totalDuration;
    return base + added > maxDuration ? durationMsg : null;
  };
  const addonDisabledReason = (a: { duration_minutes?: number }): string | null => {
    if (typeof maxDuration !== 'number') return null;
    return totalDuration + (a.duration_minutes ?? 0) > maxDuration ? durationMsg : null;
  };
  const extraDisabledReason = (mins: number): string | null => {
    if (typeof maxDuration !== 'number') return null;
    return totalDuration - form.extraMinutes + mins > maxDuration ? durationMsg : null;
  };

  useEffect(() => {
    if (!hasExtraTime && form.extraMinutes !== 0) setForm(p => ({ ...p, extraMinutes: 0 }));
  }, [hasExtraTime, form.extraMinutes]);

  // Drop additional services that are not offered in the chosen room
  useEffect(() => {
    if (arrangementServices === null || form.serviceIds.length < 2) return;
    const keep = form.serviceIds.filter((id, i) => i === 0 || arrangementServiceIdSet.has(String(id)));
    if (keep.length !== form.serviceIds.length) setForm(p => ({ ...p, serviceIds: keep }));
  }, [arrangementServices, arrangementServiceIdSet, form.serviceIds]);

  // Drop add-ons that no longer belong to any selected service
  useEffect(() => {
    if (form.addonIds.length === 0) return;
    const valid = new Set(serviceAddons.map(a => a.id));
    const keep = form.addonIds.filter(id => valid.has(id));
    if (keep.length !== form.addonIds.length) setForm(p => ({ ...p, addonIds: keep }));
  }, [serviceAddons, form.addonIds]);

  // Load therapists on step 2
  useEffect(() => {
    if (!form.serviceId) { setTherapists([]); return; }
    if (step < 2) return;
    if (therapists.length > 0 && step > 2) return;
    setTherapistsLoading(true);
    const qs = new URLSearchParams({
      branch_id:              branchId,
      no_service_list:        'true',
      check_for_availability: 'true',
      date,
      appointment_start:      toHHMM(timeSlot),
      duration:               String(totalDuration > 0 ? totalDuration : (selectedService?.duration_minutes ?? 60)),
    });
    // Every selected service must be performed by the same therapist → intersect the lists.
    const ids = form.serviceIds.length > 0 ? form.serviceIds : [form.serviceId];
    Promise.all(ids.map(id =>
      authedFetch(`/api/v1/services/${id}/therapists?${qs}`, { headers: authHeader ? { Authorization: authHeader } : undefined })
        .then(r => r.json())
        .then(d => (Array.isArray(d) ? d : (d.data ?? d.results ?? [])) as ApiTherapist[]),
    ))
      .then(lists => {
        let list: ApiTherapist[] = lists[0] ?? [];
        for (let i = 1; i < lists.length; i++) {
          const idsI = new Set(lists[i].map(t => t.id));
          list = list.filter(t => idsI.has(t.id));
        }
        // Always ensure the pre-selected (primary) therapist appears in the list
        const exists = list.some(t => t.id === therapistId);
        if (!exists) {
          const presel: ApiTherapist = { id: therapistId, full_name: therapistName, avatar: therapistPhoto ?? undefined };
          list = [presel, ...list];
        }
        setTherapists(list);
        // For double-occupancy rooms: auto-assign first two therapists
        if (needsDualTherapist) {
          setForm(p => {
            const primaryOk = !p.therapistId || list.some(t => t.id === p.therapistId);
            const chosenPrimaryId   = primaryOk ? (p.therapistId || list[0]?.id || '') : (list[0]?.id || '');
            const chosenPrimaryName = primaryOk
              ? (p.therapistSearch || (list[0] ? (list[0].full_name ?? [list[0].first_name, list[0].last_name].filter(Boolean).join(' ')) : ''))
              : (list[0] ? (list[0].full_name ?? [list[0].first_name, list[0].last_name].filter(Boolean).join(' ')) : '');
            const secondAvail = list.find(t => t.id !== chosenPrimaryId);
            const existingSecOk = p.secondaryTherapistId && p.secondaryTherapistId !== chosenPrimaryId && list.some(t => t.id === p.secondaryTherapistId);
            const chosenSecondId   = p.allowSingleTherapist ? '' : (existingSecOk ? p.secondaryTherapistId   : (secondAvail?.id ?? ''));
            const chosenSecondName = p.allowSingleTherapist ? '' : (existingSecOk ? p.secondaryTherapistSearch : (secondAvail ? (secondAvail.full_name ?? [secondAvail.first_name, secondAvail.last_name].filter(Boolean).join(' ')) : ''));
            return { ...p, therapistId: chosenPrimaryId, therapistSearch: chosenPrimaryName, secondaryTherapistId: chosenSecondId, secondaryTherapistSearch: chosenSecondName };
          });
        }
      })
      .catch(() => setTherapists([]))
      .finally(() => setTherapistsLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, form.serviceIds, authHeader, needsDualTherapist]);

  // Customer search
  useEffect(() => {
    setCustomersLoading(true);
    const t = setTimeout(() => {
      const qs = customerQuery ? `search=${encodeURIComponent(customerQuery)}` : '';
      authedFetch(`/api/v1/customers${qs ? '?' + qs : ''}`, { headers: authHeader ? { Authorization: authHeader } : undefined })
        .then(r => r.json())
        .then(d => {
          const rawList = Array.isArray(d) ? d : (d.data ?? d.results ?? []);
          const list = rawList.map((item: any, idx: number) => ({
            ...item,
            id: String(item.id ?? item.customer_id ?? item.pk ?? item.uuid ?? `cust-${idx}`),
          }));
          setCustomers(prev => {
            if (form.customerId) {
              const currentSelected = prev.find(c => String(c.id ?? (c as any).customer_id ?? (c as any).pk ?? '') === String(form.customerId));
              if (currentSelected && !list.some((c: any) => String(c.id ?? (c as any).customer_id ?? (c as any).pk ?? '') === String(form.customerId))) {
                return [currentSelected, ...list];
              }
            }
            return list;
          });
        })
        .catch(() => setCustomers([]))
        .finally(() => setCustomersLoading(false));
    }, 300);
    return () => clearTimeout(t);
  }, [customerQuery, authHeader, form.customerId]);

  const toggleService = (s: ApiService) =>
    setForm(p => {
      const ids = p.serviceIds.includes(s.id) ? p.serviceIds.filter(x => x !== s.id) : [...p.serviceIds, s.id];
      const primary = ids[0] ?? '';
      const next = { ...p, serviceIds: ids, serviceId: primary };
      // The primary service drives the room (arrangement) and extra time → reset them when it changes.
      return primary !== p.serviceId
        ? { ...next, addonIds: [], arrangementAddonIds: [], extraMinutes: 0, arrangementId: '', arrangementName: '', arrangementType: '' }
        : next;
    });
  const selectTherapist = (t: ApiTherapist) => {
    const name = t.full_name ?? [t.first_name, t.last_name].filter(Boolean).join(' ');
    // If the chosen primary was the secondary, clear the secondary
    setForm(p => ({
      ...p,
      therapistId: t.id,
      therapistSearch: name,
      ...(p.secondaryTherapistId === t.id ? { secondaryTherapistId: '', secondaryTherapistSearch: '' } : {}),
    }));
  };
  const clearTherapist  = () => setForm(p => ({ ...p, therapistId: '', therapistSearch: '' }));
  const selectSecondaryTherapist = (t: ApiTherapist) => {
    const name = t.full_name ?? [t.first_name, t.last_name].filter(Boolean).join(' ');
    setForm(p => ({ ...p, secondaryTherapistId: t.id, secondaryTherapistSearch: name }));
  };
  const clearSecondaryTherapist = () => setForm(p => ({ ...p, secondaryTherapistId: '', secondaryTherapistSearch: '', allowSingleTherapist: true }));

  const removePrimaryTherapist = () => {
    if (!form.secondaryTherapistId) return;
    setForm(p => ({
      ...p,
      therapistId: p.secondaryTherapistId,
      therapistSearch: p.secondaryTherapistSearch,
      secondaryTherapistId: '',
      secondaryTherapistSearch: '',
      allowSingleTherapist: true,
    }));
  };

  const removeSecondaryTherapist = () => {
    setForm(p => ({
      ...p,
      secondaryTherapistId: '',
      secondaryTherapistSearch: '',
      allowSingleTherapist: true,
    }));
  };

  const readdSecondaryTherapist = () => {
    const candidate = secondaryTherapistPool[0];
    if (candidate) {
      const name = (candidate.full_name ?? [candidate.first_name, candidate.last_name].filter(Boolean).join(' ')) || 'Therapist';
      setForm(p => ({
        ...p,
        secondaryTherapistId: candidate.id,
        secondaryTherapistSearch: name,
        allowSingleTherapist: false,
      }));
    } else {
      setForm(p => ({
        ...p,
        allowSingleTherapist: false,
      }));
    }
  };
  const selectCustomer  = (c: ApiCustomer) => {
    const id = String(c.id ?? (c as any).customer_id ?? (c as any).pk ?? (c as any).uuid ?? '');
    const name = (c.full_name ?? [c.first_name, c.last_name].filter(Boolean).join(' ')) || c.email || '';
    const label = [name, c.phone_number].filter(Boolean).join(' · ') || name;
    setForm(p => ({ ...p, customerId: id, customerSearch: label }));
    setSubmitError(null);
  };
  const clearCustomer   = () => {
    setForm(p => ({ ...p, customerId: '', customerSearch: '' }));
    setCustomerQuery('');
  };
  const handleCustomerCreated = (created: CreatedCustomer) => {
    const id = String(created.id);
    const fullName = created.full_name || [created.first_name, created.last_name].filter(Boolean).join(' ');
    const asApiCustomer: ApiCustomer = {
      id,
      first_name:   created.first_name ?? '',
      last_name:    created.last_name  ?? '',
      full_name:    fullName,
      phone_number: created.phone_number,
      email:        created.email,
      avatar:       created.avatar,
    };
    setCustomers(prev => [asApiCustomer, ...prev.filter(c => String(c.id ?? (c as any).customer_id ?? (c as any).pk ?? '') !== id)]);
    selectCustomer(asApiCustomer);
  };
  const toggleAddon     = (id: string) =>
    setForm(p => ({ ...p, addonIds: p.addonIds.includes(id) ? p.addonIds.filter(x => x !== id) : [...p.addonIds, id] }));
  const toggleArrAddon  = (id: string) =>
    setForm(p => ({ ...p, arrangementAddonIds: p.arrangementAddonIds.includes(id) ? p.arrangementAddonIds.filter(x => x !== id) : [...p.arrangementAddonIds, id] }));

  const goNext = () => {
    if (!form.serviceId) { setSubmitError('Please select a service.'); return; }
    if (!form.arrangementId) { setSubmitError('Please select an arrangement (room).'); return; }
    if (durationExceeded) { setSubmitError(durationMsg); return; }
    setSubmitError(null); setStep(2);
  };
  const goNextToStep3 = () => {
    if (!form.customerId) { setSubmitError('Please select a customer.'); return; }
    setSubmitError(null); setStep(3);
  };
  const goBack = () => { setSubmitError(null); setStep(1); };
  const goBackFromStep3 = () => { setSubmitError(null); setStep(2); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.serviceId || !form.arrangementId) {
      setSubmitError('Please select both service and room arrangement.');
      return;
    }
    if (!form.customerId) { setSubmitError('Please select a customer.'); return; }
    if (durationExceeded) { setSubmitError(durationMsg); return; }
    setSubmitting(true); setSubmitError(null);

    const svc             = selectedService!;
    const primaryDuration = svc.duration_minutes ?? 60;
    const multiService    = selectedServices.length > 1;
    const baseP           = parseFloat(String(svc.arrangement_price ?? svc.base_price ?? '0')) || 0;
    const timeHHMM        = toHHMM(timeSlot);
    const dateObj         = new Date(date + 'T00:00:00');
    const formattedDate   = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const activeThId      = form.therapistId || therapistId;
    const activeThName    = form.therapistSearch || therapistName;
    const customerName    = selectedCustomer
      ? ((selectedCustomer.full_name ?? [selectedCustomer.first_name, selectedCustomer.last_name].filter(Boolean).join(' ')) || 'Customer')
      : null;

    const activeThDisplayImg = selectedTherapist?.avatar ?? selectedTherapist?.photo_url ?? therapistPhoto ?? null;
    const activeThSpec        = selectedTherapist?.specialties?.[0]?.name ?? selectedTherapist?.specialization ?? '';

    // Arrangement effective price (overrides service base when set)
    const arrangementP = form.arrangementId && selectedArrangement?.arrangement_price != null
      ? parseFloat(String(selectedArrangement.arrangement_price)) || 0
      : null;
    const effectiveBaseP = arrangementP !== null ? arrangementP : baseP;

    // Display time (e.g. "1:00 PM")
    const [hh, mm]   = timeHHMM.split(':').map(Number);
    const ampm       = hh >= 12 ? 'PM' : 'AM';
    const displayH   = hh % 12 || 12;
    const displayTime = `${displayH}:${String(mm).padStart(2, '0')} ${ampm}`;

    // Invoices are created by ushbooknpay (via ushanr) when the booking is confirmed;
    // ushdesk never creates invoices directly. The number is read back from the booking response.
    const resolvedInvoiceNumber: string | null = null;

    // Timezone-aware datetimes (branch timezone) built from the customer-chosen slot.
    const apptWindow = buildAppointmentWindow(date, timeHHMM, totalDuration);
    const paidAtNow   = nowWithTimezone();

    const body = {
      // ── Service ─────────────────────────────────────────────────────────────
      service_id:       svc.id,
      service_name:     svc.name,
      service_category: svc.category ?? '',
      base_price:       fmt(svc.base_price),
      baseDuration: primaryDuration,
      service_data: {
        service_id:       svc.id,
        service_name:     svc.name,
        service_category: svc.category ?? '',
        base_price:       fmt(svc.base_price),
        arrangement_price: fmt(svc.arrangement_price ?? svc.base_price),
        duration_minutes: svc.duration_minutes ?? primaryDuration,
      },
      // Multi-service booking: all services share the same room and therapist.
      ...(multiService ? {
        services: selectedServices.map((sv, i) => ({
          service_id:       sv.id,
          service_name:     sv.name,
          service_category: sv.category ?? '',
          base_price:       fmt(priceOfService(sv, i)),
          base_duration:    sv.duration_minutes ?? 60,
          service_data: {
            service_id:        sv.id,
            service_name:      sv.name,
            service_category:  sv.category ?? '',
            base_price:        fmt(sv.base_price),
            arrangement_price: fmt(priceOfService(sv, i)),
            duration_minutes:  sv.duration_minutes ?? 60,
          },
          service_arrangement_id: form.arrangementId,
          service_arrangement_data: {
            arrangement_id:   form.arrangementId,
            arrangement_name: form.arrangementName,
            arrangement_type: form.arrangementType,
            ...(selectedArrangement?.capacity ? { capacity: selectedArrangement.capacity } : {}),
          },
        })),
      } : {}),
      // ── Branch ──────────────────────────────────────────────────────────────
      branch_id: branchId,
      branch_data: {
        branch_id:      branchId,
        branch_name:    branchName,
        branch_address: branchName,
      },
      // ── Arrangement ─────────────────────────────────────────────────────────
      ...(form.arrangementId ? {
        service_arrangement_id: form.arrangementId,
        service_arrangement_data: {
          arrangement_id:   form.arrangementId,
          arrangement_name: form.arrangementName,
          arrangement_type: form.arrangementType,
          ...(selectedArrangement?.capacity ? { capacity: selectedArrangement.capacity } : {}),
          ...(selectedArrangement?.arrangement_price != null
            ? { arrangement_price: fmt(selectedArrangement.arrangement_price) }
            : {}),
        },
      } : {}),
      // ── Therapist ───────────────────────────────────────────────────────────
      therapist_id: activeThId || null,
      therapist_data: activeThName ? {
        therapist_id:    activeThId || null,
        therapist_name:  activeThName,
        ...(activeThDisplayImg ? { photo_url: activeThDisplayImg } : {}),
        ...(activeThSpec        ? { specialization: activeThSpec }  : {}),
      } : null,
      // ── Secondary therapist (couple_room / double_room) ───────────────────
      ...(needsDualTherapist && form.secondaryTherapistId ? {
        secondary_therapist_id: form.secondaryTherapistId,
        secondary_therapist_data: {
          therapist_id:   form.secondaryTherapistId,
          therapist_name: selectedSecondaryTherapist
            ? ((selectedSecondaryTherapist.full_name ?? [selectedSecondaryTherapist.first_name, selectedSecondaryTherapist.last_name].filter(Boolean).join(' ')) || 'Therapist')
            : form.secondaryTherapistSearch,
          ...(selectedSecondaryTherapist?.avatar || selectedSecondaryTherapist?.photo_url ? { photo_url: selectedSecondaryTherapist.avatar || selectedSecondaryTherapist.photo_url } : {}),
          ...(selectedSecondaryTherapist?.specialization || selectedSecondaryTherapist?.specialties?.[0]?.name ? { specialization: selectedSecondaryTherapist.specialization || selectedSecondaryTherapist?.specialties?.[0]?.name } : {}),
        },
      } : {}),
      ...(needsDualTherapist && !form.secondaryTherapistId ? {
        allow_single_therapist: true,
      } : {}),
      // ── Add-ons ─────────────────────────────────────────────────────────────
      selected_addons: allSelectedAddons.map(a => ({

        id: a.id, name: a.name,
        description: (a as unknown as Record<string, string>).description ?? '',
        price: fmt(a.price), currency: 'KWD', is_active: true,
      })),
      addons_duration: addonDuration,
      extra_minutes:   form.extraMinutes,
      extra_price:     fmt(extraMinutesPrice),
      // ── DateTime ────────────────────────────────────────────────────────────
      date, formattedDate,
      time_slot:   timeHHMM,
      displayTime,
      timezone:          apptWindow.timezone,
      appointment_date:  apptWindow.appointment_date,
      appointment_start: apptWindow.appointment_start,
      appointment_end:   apptWindow.appointment_end,
      // ── Customer ────────────────────────────────────────────────────────────
      customer_id: form.customerId || '',
      customer_data: customerName ? {
        customer_id:   form.customerId,
        customer_name: customerName,
        phone_number:  selectedCustomer?.phone_number ?? null,
        email:         selectedCustomer?.email ?? null,
        ...(selectedCustomer?.avatar ? { avatar: selectedCustomer.avatar } : {}),
      } : null,
      customerMessage: '', customer_notes: form.notes,
      // ── Booking meta ────────────────────────────────────────────────────────
      booking_type: 'branch_service',
      pricing_details: {
        base:              fmt(multiService ? servicePrice : baseP),
        base_price:        fmt(multiService ? servicePrice : baseP),
        arrangement:       fmt(multiService ? servicePrice : effectiveBaseP),
        arrangement_price: fmt(multiService ? servicePrice : effectiveBaseP),
        addons:            fmt(addonTotal),
        addons_price:      fmt(addonTotal),
        extratime:         fmt(extraMinutesPrice),
        extra_time:        fmt(extraMinutesPrice),
        extra_time_price:  fmt(extraMinutesPrice),
        subtotal:          fmt(subtotalPrice),
        discount:          fmt(discountAmount),
        discount_amount:   fmt(discountAmount),
        discount_requested_by: discountAmount > 0 ? discountRequestedBy.trim() : null,
        total:             fmt(totalPrice),
        total_price:       fmt(totalPrice),
        currency:          'KWD',
        invoice_number:    paymentMethod === 'completed' ? resolvedInvoiceNumber : null,
        invoice_id:        paymentMethod === 'completed' ? resolvedInvoiceNumber : null,
      },
      discount:       fmt(discountAmount),
      discount_requested_by: discountAmount > 0 ? discountRequestedBy.trim() : null,
      total_price:    fmt(totalPrice),
      total_duration: totalDuration,
      currency: 'KWD',
      status:           'confirmed',
      payment_status:   'pending',
      payment_through:  'ushdesk',
      payment_provider: null,
      payment_gateway:  null,
      payment_method:   paymentOption === 'pay_on_branch' ? 'on_branch' : 'pay_now',
      source:           'ushdesk',
      transaction_id:   null,
      reference_id:     null,
      invoice_id:       null,
      invoice_number:   null,
      invoice_reference: null,
      receipt_image:    null,
      transaction_date: null,
      paid_at:          null,
      payment_data:     null,
      payments_data:    null,
    };

    try {
      const res  = await authedFetch('/booknpay/api/v1/bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
        body:   JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errObj = json as Record<string, unknown>;
        console.error('[TherapistScheduleBooking] POST failed', res.status, errObj);
        const errField = errObj.error;
        const nestedMsg = (errField && typeof errField === 'object')
          ? ((errField as Record<string, unknown>).message ?? (errField as Record<string, unknown>).detail)
          : (typeof errField === 'string' ? errField : null);
        let msg = (errObj.detail ?? errObj.message ?? nestedMsg ?? errObj.non_field_errors);
        if (!msg) {
          if (res.status === 401) {
            msg = 'Authentication failed (401). Your session may have expired. Please log in again.';
          } else {
            msg = Object.keys(errObj).length > 0 ? JSON.stringify(errObj) : `Booking failed with status ${res.status}`;
          }
        }
        throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
      }
      const result = (json as Record<string, unknown>).data ?? json;
      const raw    = result as Record<string, unknown>;
      const rid    = String(raw.id ?? raw.booking_id ?? raw.bookings_id ?? raw.pk ?? '')
        .replace('undefined', '').replace('null', '');

      const returnedInvoice = String(
        raw.invoice_number ??
        raw.invoice_id ??
        raw.invoice_reference ??
        (raw.payments_data as Record<string, unknown>)?.invoice_number ??
        (raw.payments_data as Record<string, unknown>)?.invoice_id ??
        (raw.payment_data as Record<string, unknown>)?.invoice_number ??
        (raw.payment_data as Record<string, unknown>)?.invoice_id ??
        ''
      );
      if (returnedInvoice) {
        setInvoiceId(returnedInvoice);
      }

      const tSnap     = selectedTherapist;
      const cSnap     = selectedCustomer;
      const tNameSnap = tSnap
        ? ((tSnap.full_name ?? [tSnap.first_name, tSnap.last_name].filter(Boolean).join(' ')) || activeThName)
        : activeThName;
      const cNameSnap = cSnap
        ? ((cSnap.full_name ?? [cSnap.first_name, cSnap.last_name].filter(Boolean).join(' ')) || 'Customer')
        : '';

      setSnapTherapistName(tNameSnap);
      setSnapTherapistImg(tSnap?.avatar ?? tSnap?.photo_url ?? therapistPhoto ?? '');
      setSnapCustomerName(cNameSnap);
      setSnapCustomerImg(cSnap?.avatar ?? '');
      setSnapCustomerPhone(cSnap?.phone_number ?? '');
      setBookingResult(raw);
      setBookingId(rid);

      const extractedInvoiceNumber = String(
        raw.invoice_number ??
        (raw.payment_data as Record<string, unknown>)?.invoice_number ??
        (raw.payments_data as Record<string, unknown>)?.invoice_number ??
        ''
      ).replace('null', '').replace('undefined', '').trim();

      const extractedInvoiceId = String(
        raw.invoice_id ??
        (raw.payment_data as Record<string, unknown>)?.invoice_id ??
        (raw.payments_data as Record<string, unknown>)?.invoice_id ??
        ''
      ).replace('null', '').replace('undefined', '').trim();

      if (paymentOption === 'pay_now') {
        setCreatedBookingInfo({
          id: rid,
          bookingNumber: String(raw.booking_number ?? raw.bookings_id ?? rid),
          invoiceId: extractedInvoiceId || undefined,
          invoiceNumber: extractedInvoiceNumber || undefined,
          amount: fmt(totalPrice),
          customerName: cNameSnap,
          customerPhone: cSnap?.phone_number ?? '',
        });
        setShowMakePayment(true);
        onSuccess?.();
      } else {
        onSuccess?.();
        onClose();
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create booking');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Cancel booking ─────────────────────────────────────────────────────────
  const handleCancelBooking = async () => {
    const id = bookingId;
    if (!id) { setCancelBookingError('Booking ID not found.'); return; }
    if (!canCancel) {
      setCancelBookingError(cancellationEligibility.reason || 'Cancellations within 12 hours of appointment time require Administrator, Branch Manager, Finance Manager, or Customer Support Manager privileges.');
      return;
    }
    if (!window.confirm('Are you sure you want to cancel this booking? This action cannot be undone.')) return;
    setCancellingBooking(true); setCancelBookingError(null);
    try {
      // Use /status/ endpoint (staff-accessible) rather than /cancel/ (customer-only)
      const curPaymentStatus = (bookingResult?.payment_status ?? bookingResult?.paymentStatus ?? '').toString().toLowerCase().trim();
      const curStatus = (bookingResult?.status ?? bookingResult?.booking_status ?? '').toString().toLowerCase().trim();
      const isPaid = (
        curPaymentStatus === 'success' ||
        curPaymentStatus === 'paid' ||
        curPaymentStatus === 'completed' ||
        Boolean(bookingResult?.is_paid)
      ) && curStatus !== 'payment_pending' && curPaymentStatus !== 'pending';

      const res = await authedFetch(`/booknpay/api/v1/bookings/${id}/status/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
        body: JSON.stringify({
          status:         'cancelled',
          payment_status: isPaid ? 'refunded' : 'cancelled',
          reason:         'Cancelled from ushdesk',
          source:         'ushdesk',
          transaction_id: transactionRefId || (bookingResult?.transaction_id as string) || (bookingResult?.payments_data?.transaction_id as string) || null,
          reference_id:   transactionRefId || (bookingResult?.reference_id as string) || (bookingResult?.payments_data?.reference_id as string) || null,
          invoice_id:     invoiceId || (bookingResult?.invoice_number as string) || (bookingResult?.invoice_id as string) || (bookingResult?.payments_data?.invoice_id as string) || null,
          invoice_number: invoiceId || (bookingResult?.invoice_number as string) || (bookingResult?.invoice_id as string) || (bookingResult?.payments_data?.invoice_number as string) || null,
          payments_data: {
            ...(typeof bookingResult?.payments_data === 'object' ? bookingResult.payments_data : {}),
            transaction_id: transactionRefId || bookingResult?.transaction_id,
            reference_id:   transactionRefId || bookingResult?.reference_id,
            invoice_id:     invoiceId || bookingResult?.invoice_number || bookingResult?.invoice_id,
            invoice_number: invoiceId || bookingResult?.invoice_number || bookingResult?.invoice_id,
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = (json as Record<string, unknown>).detail ??
          (json as Record<string, unknown>).message ??
          `Error ${res.status}`;
        throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
      }
      setCancelBookingDone(true);
      // Trigger a schedule refresh so the cancelled slot becomes free
      onSuccess?.();
    } catch (err) {
      setCancelBookingError(err instanceof Error ? err.message : 'Failed to cancel booking');
    } finally {
      setCancellingBooking(false);
    }
  };

  const handleConfirmPayment = async () => {
    const raw = bookingResult as Record<string, unknown> | null;
    const id  = bookingId ||
      String(raw?.id ?? raw?.booking_id ?? raw?.bookings_id ?? raw?.pk ?? '')
        .replace('undefined', '').replace('null', '');
    if (!id) { setConfirmPaymentError('Booking ID not found. Cannot confirm payment.'); return; }
    setConfirmingPayment(true); setConfirmPaymentError(null);
    try {
      // ── 1. PATCH booking status → confirmed ──────────────────────────────────
      const customerName = selectedCustomer
        ? ((selectedCustomer.full_name ?? [selectedCustomer.first_name, selectedCustomer.last_name].filter(Boolean).join(' ')) || 'Customer')
        : snapCustomerName || '';

      // The real invoice number (ushanr invoices.name) is assigned by ushbooknpay on confirmation.
      const resolvedConfirmInvoice: string | null =
        invoiceId || (bookingResult?.invoice_number as string) || null;

      // transaction_date: the staff-entered value is normalised to branch tz; empty => now (never null)
      const txnDateIso = toZonedIsoFromLocal(paymentForm.transaction_date);
      const confirmWindow = buildAppointmentWindow(date, timeSlot, totalDuration);

      const statusPayload = {
        status:         'confirmed',
        payment_status: 'success',
        payment_through:  'ushdesk',
        payment_provider: paymentProvider ?? 'KNET Card',
        reason:         'Payment Success',
        source:         'ushdesk',
        invoice_id:     resolvedConfirmInvoice,
        invoice_number: resolvedConfirmInvoice,
        payments_data: {
          is_paid:          true,
          invoice_id:       resolvedConfirmInvoice,
          invoice_number:   resolvedConfirmInvoice,
          status:           'Paid',
          reference_id:     paymentForm.reference_id,
          invoice_value:    paymentForm.total_amount,
          transaction_date: txnDateIso,
          paid_at:          txnDateIso,
          payment_gateway:  (paymentProvider ?? 'KNET Card') === 'KNET Card' ? 'KNET' : (paymentProvider ?? 'KNET Card'),
          payment_provider: paymentProvider ?? 'KNET Card',
          payment_through:  'ushdesk',
          trace_id:         paymentForm.trace_id,
          received_by:      paymentForm.received_by,
        },
      };
      const statusRes = await authedFetch(`/booknpay/api/v1/bookings/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
        body: JSON.stringify(statusPayload),
      });
      const statusJson = await statusRes.json().catch(() => ({}));
      if (!statusRes.ok) {
        const errObj = statusJson as Record<string, unknown>;
        const errField = errObj.error;
        const nestedMsg = (errField && typeof errField === 'object')
          ? ((errField as Record<string, unknown>).message ?? (errField as Record<string, unknown>).detail)
          : (typeof errField === 'string' ? errField : null);
        const msg = (errObj.detail ?? errObj.message ?? nestedMsg ?? `Error ${statusRes.status}`);
        throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
      }

      // ── 2. POST payment record ────────────────────────────────────────────────
      // Resolve fields from bookingResult + component state
      const activeThId   = form.therapistId || therapistId;
      const activeThName = form.therapistSearch || therapistName;

      const timeHHMM = (() => {
        const parts = timeSlot.trim().split(' ');
        const [hStr, mStr] = parts[0].split(':');
        const ampm = parts[1] ?? '';
        let h = parseInt(hStr, 10);
        const m = parseInt(mStr, 10);
        if (ampm === 'AM' && h === 12) h = 0;
        if (ampm === 'PM' && h !== 12) h += 12;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      })();

      const paymentRecord = {
        // ── Booking reference ──────────────────────────────────────────────────
        booking_id:   id,
        booking_data: raw ?? {},
        booking_type: 'branch_service',
        source:       'ushdesk',

        // ── Transaction details (from payment form) ───────────────────────────
        invoice_id:       resolvedConfirmInvoice,
        invoice_number:   resolvedConfirmInvoice,
        reference_id:     paymentForm.reference_id,
        trace_id:         paymentForm.trace_id,
        transaction_date: txnDateIso,
        paid_at:          txnDateIso,
        total_amount:     parseFloat(paymentForm.total_amount) || totalPrice,
        invoice_value:    paymentForm.total_amount,
        received_by:      paymentForm.received_by,
        payment_gateway:  (paymentProvider ?? 'KNET Card') === 'KNET Card' ? 'KNET' : (paymentProvider ?? 'KNET Card'),
        payment_status:   'success',
        is_paid:          true,
        status:           'Paid',
        payment_through:  'ushdesk',
        payment_provider: paymentProvider ?? 'KNET Card',
        provider:         paymentProvider ?? 'KNET Card',
        currency:         'KWD',

        // ── Service ────────────────────────────────────────────────────────────
        service_id:   selectedService?.id ?? (raw?.service_id as string) ?? '',
        service_name: selectedServices.length > 0 ? selectedServices.map(x => x.name).join(', ') : ((raw?.service_name as string) ?? ''),
        service_data: {
          service_id:        selectedService?.id ?? '',
          service_name:      selectedService?.name ?? '',
          service_category:  selectedService?.category ?? '',
          base_price:        fmt(selectedService?.base_price),
          arrangement_price: fmt(selectedService?.arrangement_price ?? selectedService?.base_price),
          duration_minutes:  selectedService?.duration_minutes ?? 60,
        },

        // ── Branch ─────────────────────────────────────────────────────────────
        branch_id:   branchId,
        branch_name: branchName,
        branch_data: {
          branch_id:   branchId,
          branch_name: branchName,
        },

        // ── Arrangement ────────────────────────────────────────────────────────
        ...(form.arrangementId ? {
          service_arrangement_id: form.arrangementId,
          service_arrangement_data: {
            arrangement_id:    form.arrangementId,
            arrangement_name:  form.arrangementName,
            arrangement_type:  form.arrangementType,
            ...(selectedArrangement?.arrangement_price != null
              ? { arrangement_price: fmt(selectedArrangement.arrangement_price) }
              : {}),
          },
        } : {}),

        // ── Therapist ──────────────────────────────────────────────────────────
        therapist_id:   activeThId || null,
        therapist_name: activeThName,
        therapist_data: activeThName ? {
          therapist_id:   activeThId || null,
          therapist_name: activeThName,
          ...(selectedTherapist?.avatar ?? selectedTherapist?.photo_url ?? therapistPhoto
            ? { photo_url: selectedTherapist?.avatar ?? selectedTherapist?.photo_url ?? therapistPhoto }
            : {}),
          ...(selectedTherapist?.specialties?.[0]?.name ?? selectedTherapist?.specialization
            ? { specialization: selectedTherapist?.specialties?.[0]?.name ?? selectedTherapist?.specialization }
            : {}),
        } : null,

        // ── Customer ───────────────────────────────────────────────────────────
        customer_id:   form.customerId || (raw?.customer_id as string) || '',
        customer_name: customerName,
        customer_data: customerName ? {
          customer_id:   form.customerId,
          customer_name: customerName,
          phone_number:  selectedCustomer?.phone_number ?? snapCustomerPhone ?? null,
          email:         selectedCustomer?.email ?? null,
        } : null,

        // ── Add-ons ────────────────────────────────────────────────────────────
        selected_addons: allSelectedAddons.map(a => ({
          id:       a.id,
          name:     a.name,
          price:    fmt(a.price),
          currency: 'KWD',
          duration: a.duration_minutes ?? 0,
        })),
        addons_total:    fmt(addonTotal),
        addons_duration: addonDuration,

        // ── Extra time ─────────────────────────────────────────────────────────
        extra_minutes: form.extraMinutes,
        extra_price:   fmt(extraMinutesPrice),

        // ── Appointment date/time ──────────────────────────────────────────────
        date,
        time_slot:    timeHHMM,
        display_time: timeSlot,
        timezone:          confirmWindow.timezone,
        appointment_date:  confirmWindow.appointment_date,
        appointment_start: confirmWindow.appointment_start,
        appointment_end:   confirmWindow.appointment_end,

        // ── Pricing summary ────────────────────────────────────────────────────
        pricing_details: {
          base_price:        fmt(servicePrice),
          arrangement_price: fmt(servicePrice),
          addons_price:      fmt(addonTotal),
          extra_time_price:  fmt(extraMinutesPrice),
          subtotal:          fmt(totalPrice),
          total:             fmt(totalPrice),
          total_price:       fmt(totalPrice),
          currency:          'KWD',
        },
        total_price:    fmt(totalPrice),
        total_duration: totalDuration,
      };

      // Fire the payment record creation — errors are non-fatal (booking already confirmed)
      try {
        const payRes = await authedFetch('/booknpay/api/v1/payments/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(authHeader ? { Authorization: authHeader } : {}),
          },
          body: JSON.stringify(paymentRecord),
        });
        const payJson = await payRes.json().catch(() => ({}));
        if (!payRes.ok) {
          console.warn('[TherapistScheduleBooking] Payment record creation failed', payRes.status, payJson);
        }
      } catch (payErr) {
        console.warn('[TherapistScheduleBooking] Payment record POST error', payErr);
      }

      setConfirmPaymentSuccess(true);
      setTimeout(() => { onSuccess?.(); onClose(); }, 1800);
    } catch (err) {
      setConfirmPaymentError(err instanceof Error ? err.message : 'Failed to confirm payment');
    } finally {
      setConfirmingPayment(false);
    }
  };

  const updatePaymentField = (field: keyof PaymentForm) => (v: string) =>
    setPaymentForm(prev => ({ ...prev, [field]: v }));

  const dateObj   = new Date(date + 'T00:00:00');
  const dayName   = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
  const dayNum    = dateObj.getDate();
  const monthFull = dateObj.toLocaleDateString('en-US', { month: 'long' });
  const yearFull  = dateObj.getFullYear();

  const activeThImg          = selectedTherapist?.avatar ?? selectedTherapist?.photo_url ?? (form.therapistId === therapistId ? therapistPhoto : '') ?? '';
  const activeThDisplayName  = selectedTherapist
    ? ((selectedTherapist.full_name ?? [selectedTherapist.first_name, selectedTherapist.last_name].filter(Boolean).join(' ')) || form.therapistSearch || therapistName)
    : (form.therapistSearch || therapistName);
  const activeThSpec = selectedTherapist?.specialties?.[0]?.name ?? selectedTherapist?.specialization ?? '';

  // If payment modal is opened for "Pay now", close the booking popup window and render MakePaymentModal
  if (showMakePayment && createdBookingInfo) {
    return (
      <MakePaymentModal
        isOpen={showMakePayment}
        onClose={() => {
          setShowMakePayment(false);
          onClose();
        }}
        bookingId={createdBookingInfo.id}
        bookingNumber={createdBookingInfo.bookingNumber}
        invoiceId={createdBookingInfo.invoiceId}
        invoiceNumber={createdBookingInfo.invoiceNumber}
        amount={createdBookingInfo.amount}
        customerName={createdBookingInfo.customerName}
        customerPhone={createdBookingInfo.customerPhone}
        initialProviderId="knet_card"
        allowSplitPayment={true}
        onSuccess={() => {
          setShowMakePayment(false);
          onSuccess?.();
          onClose();
        }}
      />
    );
  }

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl h-[88vh] flex flex-col rounded-3xl border border-border/60 bg-card shadow-2xl overflow-hidden">

        {/* Accent bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-primary to-accent shrink-0" />

        {/* Top header */}
        <div className="shrink-0 flex items-center justify-between gap-4 border-b border-border/40 px-6 pt-4 pb-3">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-primary" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
              New Therapist Schedule Booking
            </p>
            {step <= 3 && (
              <div className="flex items-center gap-1 ml-2">
                {([1, 2, 3] as const).map((n) => (
                  <span key={n} className={cn(
                    'inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold transition',
                    step === n ? 'bg-primary text-white shadow-sm'
                      : step > n ? 'bg-emerald-500 text-white'
                      : 'bg-muted text-muted-foreground',
                  )}>
                    {step > n ? <CheckCircle2 className="h-3 w-3" /> : n}
                  </span>
                ))}
                <span className="text-[11px] text-muted-foreground font-medium ml-1">
                  {step === 1 ? 'Service & Add-ons' : step === 2 ? 'Customer & Notes' : 'Payment Option'}
                </span>
              </div>
            )}
            {step === 4 && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" /> Booking Created
              </span>
            )}
            {step === 5 && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
                <CreditCard className="h-3 w-3" /> Confirm Payment
              </span>
            )}
          </div>
          <button onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-muted/60 hover:bg-muted transition"
            aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-header */}
        {(() => {
          const showDualTherapists = Boolean(form.secondaryTherapistId);
          return (
            <div className="shrink-0 border-b border-border/40 bg-muted/20">
              <div className="flex items-stretch divide-x border-border/40">

                {/* Therapist portrait(s) */}
                <div className={cn(
                  "flex flex-col items-center justify-center shrink-0",
                  showDualTherapists ? "w-[46%] px-2.5 py-3 gap-1" : "w-[32%] px-5 py-4 gap-2"
                )}>
                  {showDualTherapists ? (() => {
                    const t1Name = activeThDisplayName;
                    const t1Img  = activeThImg;

                    const t2Name = selectedSecondaryTherapist
                      ? ((selectedSecondaryTherapist.full_name ?? [selectedSecondaryTherapist.first_name, selectedSecondaryTherapist.last_name].filter(Boolean).join(' ')) || 'Therapist 2')
                      : form.secondaryTherapistSearch || '';
                    const t2Img  = selectedSecondaryTherapist?.avatar ?? selectedSecondaryTherapist?.photo_url;
                    const t2Spec = selectedSecondaryTherapist?.specialties?.[0]?.name ?? selectedSecondaryTherapist?.specialization ?? '';

                    return (
                      <div className="w-full flex flex-col items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                          <Heart className="h-2.5 w-2.5 fill-rose-500" />
                          <span>2 Therapists Assigned</span>
                        </span>

                        <div className="flex items-start justify-center gap-2 w-full">
                          {/* Therapist 1 */}
                          <div className="flex flex-col items-center flex-1 min-w-0">
                            <div className="relative">
                              <div className="absolute -inset-0.5 rounded-full bg-primary/20 blur-sm" />
                              <div className="relative h-[48px] w-[48px] rounded-full ring-2 ring-primary/40 shadow-md overflow-hidden bg-muted">
                                {t1Img ? (
                                  <img src={t1Img} alt={t1Name} className="h-full w-full object-cover" />
                                ) : (
                                  <div className="h-full w-full grid place-items-center bg-gradient-to-br from-primary/80 to-accent text-white text-xs font-black">
                                    {t1Name.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                              </div>
                              <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 ring-1.5 ring-card shadow-xs">
                                <CheckCircle2 className="h-2.5 w-2.5 text-white" />
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] font-extrabold text-foreground leading-tight truncate max-w-[90px] text-center" title={t1Name}>
                              {t1Name}
                            </p>
                            <span className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold text-primary">
                              <span className="h-1 w-1 rounded-full bg-primary inline-block" /> Therapist 1
                            </span>
                          </div>

                          {/* Divider */}
                          <div className="self-center flex flex-col items-center justify-center pt-2">
                            <span className="text-[11px] font-black text-rose-400">&amp;</span>
                          </div>

                          {/* Therapist 2 */}
                          <div className="flex flex-col items-center flex-1 min-w-0">
                            <div className="relative">
                              <div className="absolute -inset-0.5 rounded-full bg-rose-500/20 blur-sm" />
                              <div className="relative h-[48px] w-[48px] rounded-full ring-2 ring-rose-400/40 shadow-md overflow-hidden bg-muted">
                                {t2Img ? (
                                  <img src={t2Img} alt={t2Name || 'Therapist 2'} className="h-full w-full object-cover" />
                                ) : t2Name ? (
                                  <div className="h-full w-full grid place-items-center bg-gradient-to-br from-rose-500 to-amber-500 text-white text-xs font-black">
                                    {t2Name.slice(0, 2).toUpperCase()}
                                  </div>
                                ) : (
                                  <div className="h-full w-full grid place-items-center bg-muted text-muted-foreground">
                                    <User className="h-5 w-5" />
                                  </div>
                                )}
                              </div>
                              {t2Name && (
                                <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 ring-1.5 ring-card shadow-xs">
                                  <CheckCircle2 className="h-2.5 w-2.5 text-white" />
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[11px] font-extrabold text-foreground leading-tight truncate max-w-[90px] text-center" title={t2Name || 'Therapist 2'}>
                              {t2Name || 'Therapist 2'}
                            </p>
                            {t2Spec && (
                              <p className="text-[9px] text-muted-foreground truncate max-w-[90px] text-center" title={t2Spec}>{t2Spec}</p>
                            )}
                            <span className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 px-1.5 py-0.5 text-[9px] font-bold">
                              <span className="h-1 w-1 rounded-full bg-rose-500 inline-block" /> Therapist 2
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })() : (
                    <>
                      <div className="relative">
                        <div className="absolute -inset-1.5 rounded-full opacity-20 blur-xl bg-primary/30" />
                        <div className="relative h-[64px] w-[64px] rounded-full ring-2 ring-primary/40 shadow-xl overflow-hidden">
                          {activeThImg
                            ? <img src={activeThImg} alt={activeThDisplayName} className="h-full w-full object-cover" />
                            : <div className="h-full w-full grid place-items-center bg-gradient-to-br from-primary/80 to-accent text-white text-lg font-black">
                                {activeThDisplayName.slice(0, 2).toUpperCase()}
                              </div>
                          }
                        </div>
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-card shadow-sm">
                          <CheckCircle2 className="h-3 w-3 text-white" />
                        </span>
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-extrabold text-foreground leading-tight truncate max-w-[110px]">
                          {activeThDisplayName}
                        </p>
                        <span className="mt-1 inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary inline-block" />
                          Therapist
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Branch */}
                <div className={cn(
                  "flex flex-col items-center justify-center gap-1.5 shrink-0",
                  showDualTherapists ? "w-[24%] px-2.5 py-3" : "w-[28%] px-4 py-4"
                )}>
                  <div className="h-[44px] w-[44px] rounded-2xl grid place-items-center bg-gradient-to-br from-primary/10 to-accent/10 border border-primary/20">
                    <CalendarDays className="h-5 w-5 text-primary" />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-extrabold text-foreground leading-tight truncate max-w-[95px]">
                      {branchName || 'Branch'}
                    </p>
                    <span className="mt-1 inline-flex items-center gap-0.5 rounded-full bg-sky-100 dark:bg-sky-950/40 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-500 inline-block" />
                      Direct Booking
                    </span>
                  </div>
                </div>

                {/* Date + time */}
                <div className={cn(
                  "flex items-center justify-end min-w-0",
                  showDualTherapists ? "w-[30%] shrink-0 px-3 py-3 gap-2.5" : "flex-1 px-4 py-4 gap-3.5"
                )}>
                  <div className={cn(
                    "flex flex-col items-center justify-center rounded-2xl shrink-0 shadow-lg",
                    showDualTherapists ? "w-[52px] h-[66px]" : "w-[60px] h-[72px]"
                  )}
                    style={{ background: 'linear-gradient(160deg, #3b2f2f 0%, #4a3728 100%)' }}>
                    <p className="text-[10px] font-semibold text-white/70 uppercase tracking-widest leading-none mb-1">{dayName}</p>
                    <p className={cn(
                      "font-black text-white leading-none",
                      showDualTherapists ? "text-[26px]" : "text-[30px]"
                    )}>{dayNum}</p>
                  </div>
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Appointment Date</p>
                      <p className={cn(
                        "font-extrabold text-foreground leading-tight",
                        showDualTherapists ? "text-xs" : "text-sm"
                      )}>{monthFull} {dayNum}, {yearFull}</p>
                    </div>
                    <div className="inline-flex items-center gap-1.5 rounded-xl border border-primary/20 bg-primary/5 px-2.5 py-1 w-fit">
                      <div className="grid h-4 w-4 place-items-center rounded-lg bg-primary/15 text-primary shrink-0">
                        <Clock className="h-2.5 w-2.5" />
                      </div>
                      <div>
                        <p className="text-[8px] font-bold uppercase tracking-widest text-primary/70 leading-none">Time Slot</p>
                        <p className="text-[11px] font-extrabold text-primary leading-tight">{timeSlot}</p>
                      </div>
                      {totalDuration > 0 && (
                        <>
                          <span className="text-primary/40 text-xs">·</span>
                          <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                            <Timer className="h-2.5 w-2.5" />{totalDuration}m
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto min-h-0">
          <form id="ts-booking-form" onSubmit={handleSubmit}>

            {/* ── STEP 1: Service ── */}
            {step === 1 && (
              <div className="px-6 py-5 space-y-5">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Scissors className="h-4 w-4 text-primary" />
                    <p className="text-sm font-extrabold">Select Service</p>
                    {servicesLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
                  </div>
                  <FLabel>Search & Select *</FLabel>
                  <MultiSelectDrop<ApiService>
                    items={filteredServices}
                    selectedIds={form.serviceIds}
                    getId={(sv) => String(sv.id ?? '')}
                    search={form.serviceSearch}
                    placeholder={servicesLoading ? 'Loading services\u2026' : 'Search & tick one or more services\u2026'}
                    loading={servicesLoading}
                    icon={Scissors}
                    onSearch={(q) => setForm(p => ({ ...p, serviceSearch: q }))}
                    onToggle={toggleService}
                    getDisabledReason={serviceDisabledReason}
                    renderItem={(sv, checked) => (
                      <div className="flex items-start gap-3 py-3 pr-4">
                        <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                          <Scissors className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {checked && selectedServices.length > 1 && (
                              <span className="rounded bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-black shrink-0">
                                #{form.serviceIds.indexOf(sv.id) + 1}
                              </span>
                            )}
                            <p className="text-sm font-semibold truncate">{sv.name}</p>
                            {(sv.is_packaged_services === true || String(sv.is_packaged_services).toLowerCase() === 'true') && (
                              <span className="rounded-md bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-purple-600 dark:text-purple-400">
                                Package
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {sv.category && <span className="mr-2">{sv.category}</span>}
                            {sv.duration_minutes && <span>{sv.duration_minutes} min</span>}
                          </p>
                        </div>
                        {(sv.arrangement_price ?? sv.base_price) && (
                          <p className="shrink-0 text-sm font-bold text-primary mt-0.5">
                            {fmt(sv.arrangement_price ?? sv.base_price)} KWD
                          </p>
                        )}
                        {checked && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 mt-1" />}
                      </div>
                    )}
                  />
                  {typeof maxDuration === 'number' && (
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      Available time from {timeSlot}: <span className="font-bold text-foreground">{maxDuration} min</span>
                      {' · '}Selected: <span className={cn('font-bold', durationExceeded ? 'text-destructive' : 'text-foreground')}>{totalDuration} min</span>
                    </p>
                  )}
                  {selectedServices.map((sv, idx) => (
                    <div key={sv.id} className="mt-2 flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {selectedServices.length > 1 && (
                            <span className="rounded-md bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-black shrink-0">
                              #{idx + 1}
                            </span>
                          )}
                          <p className="text-xs font-bold text-primary truncate">
                            {sv.name}
                          </p>
                          {idx === 0 && isPackagedService && (
                            <span className="rounded-md bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-purple-600 dark:text-purple-400">
                              Packaged Service
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          {sv.duration_minutes && <span>{sv.duration_minutes} min</span>}
                          {sv.category && <span> · {sv.category}</span>}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-extrabold text-primary">
                        {fmt(idx === 0 ? primaryPrice : priceOfService(sv, idx))} KWD
                      </p>
                      <button
                        type="button"
                        onClick={() => toggleService(sv)}
                        className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-muted/80 text-muted-foreground hover:bg-muted transition"
                        aria-label={`Remove ${sv.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>

                {hasExtraTime && (
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Timer className="h-3.5 w-3.5 text-muted-foreground" />
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Extra Time
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {extraOptions.map((mins) => {
                        const active = form.extraMinutes === mins;
                        const price = calcExtraPrice(mins);
                        const blocked = !active && Boolean(extraDisabledReason(mins));
                        return (
                          <button
                            key={mins}
                            type="button"
                            disabled={blocked}
                            title={blocked ? durationMsg : undefined}
                            onClick={() => setForm(p => ({ ...p, extraMinutes: mins }))}
                            className={cn(
                              'flex flex-col items-center justify-center rounded-xl border py-2.5 px-2 text-center transition cursor-pointer',
                              blocked && 'opacity-45 cursor-not-allowed',
                              active
                                ? 'border-primary/50 bg-primary/10 text-primary shadow-sm ring-1 ring-primary/30'
                                : 'border-border bg-muted/20 text-muted-foreground hover:bg-muted/40 hover:text-foreground',
                            )}
                          >
                            <p className="text-sm font-extrabold">{mins === 0 ? 'None' : `${mins} min`}</p>
                            <p className="text-[11px] font-semibold mt-0.5 opacity-80">
                              {mins === 0 ? '+0 KWD' : `+${fmt(price)} KWD`}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ── Arrangement picker ── */}
                {selectedService && (
                  <div>
                    {/* Header */}
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <p className="text-base font-extrabold text-foreground">Select Room</p>
                        {arrangementsLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
                      </div>
                      {arrangements.length > 0 && (
                        <span className="text-sm font-semibold text-muted-foreground">
                          {arrangements.length} option{arrangements.length !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    {!arrangementsLoading && arrangements.length === 0 && (
                      <p className="text-xs text-muted-foreground italic">No arrangements available for this branch</p>
                    )}

                    {arrangements.length > 0 && (
                      <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1"
                        style={{ scrollbarWidth: 'none' }}>
                        {arrangements.map((arr) => {
                          const cfg      = getArrCfg(arr.arrangement_type);
                          const Icon     = cfg.Icon;
                          const isSelected = form.arrangementId === arr.id;
                          const price    = arr.arrangement_price ?? arr.base_price;
                          const imgSrc   = arr.image ?? arr.photo_url ?? arr.thumbnail ?? null;
                          const isMulti  = selectedServices.length > 1;
                          return (
                            <button
                              key={arr.id}
                              type="button"
                              onClick={() => setForm(p => isSelected
                                ? { ...p, arrangementId: '', arrangementName: '', arrangementType: '' }
                                : { ...p, arrangementId: arr.id, arrangementName: arr.name, arrangementType: arr.arrangement_type ?? '' }
                              )}
                              className={cn(
                                'relative flex-shrink-0 w-[140px] rounded-2xl overflow-hidden transition-all duration-200 group',
                                isMulti ? 'min-h-[190px] h-auto' : 'h-[175px]',
                                isSelected
                                  ? 'ring-[3px] ring-offset-2 ring-offset-card'
                                  : 'ring-1 ring-border hover:ring-2 hover:ring-border/80',
                              )}
                              style={isSelected ? { '--tw-ring-color': '#c9a96e' } as React.CSSProperties : {}}
                            >
                              {/* Background: image or gradient */}
                              {imgSrc ? (
                                <img
                                  src={imgSrc}
                                  alt={arr.name}
                                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <div className={cn(
                                  'absolute inset-0 bg-gradient-to-br transition-transform duration-300 group-hover:scale-105',
                                  cfg.gradient,
                                )}>
                                  {/* Decorative icon watermark */}
                                  <div className="absolute inset-0 flex items-center justify-center opacity-20">
                                    <Icon className={cn('h-20 w-20', cfg.iconColor)} />
                                  </div>
                                </div>
                              )}

                              {/* Always-on dark gradient overlay for text contrast */}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/25" />

                              {/* Selected checkmark badge (top-right) */}
                              {isSelected && (
                                <div className="absolute top-2.5 right-2.5 z-20 flex h-7 w-7 items-center justify-center rounded-full shadow-lg"
                                  style={{ background: '#c9a96e' }}>
                                  <CheckCircle2 className="h-4 w-4 text-white" />
                                </div>
                              )}

                              {/* Card content: Title in the middle (wrapped), price at the bottom */}
                              <div className="relative z-10 h-full w-full flex flex-col justify-between p-3 pointer-events-none">
                                {/* Top spacer for badge balance */}
                                <div className="h-6 shrink-0" />

                                {/* Title in the middle, wrapped to next line */}
                                <div className="flex-1 flex items-center justify-center px-1 py-1">
                                  <p className="text-[13px] font-extrabold text-white leading-snug text-center break-words whitespace-normal line-clamp-3">
                                    {arr.name}
                                  </p>
                                </div>

                                {/* Price at the bottom */}
                                <div className="shrink-0 pt-1 pb-0.5">
                                  {isMulti ? (
                                    <div className="space-y-0.5">
                                      {selectedServices.map((sv, idx) => {
                                        const p = idx === 0
                                          ? (arr.arrangement_price != null
                                              ? (parseFloat(String(arr.arrangement_price)) || 0)
                                              : (parseFloat(String(arr.base_price ?? sv.arrangement_price ?? sv.base_price ?? '0')) || 0))
                                          : (form.arrangementId === arr.id
                                              ? priceOfService(sv, idx)
                                              : (parseFloat(String(sv.arrangement_price ?? sv.base_price ?? '0')) || 0));
                                        return (
                                          <p
                                            key={sv.id || idx}
                                            className="text-[11px] font-bold leading-tight text-center"
                                            style={{ color: isSelected ? '#f0d49a' : '#d4b483' }}
                                          >
                                            <span className="font-extrabold mr-1 opacity-90">#{idx + 1}</span>
                                            {fmt(p)} KWD
                                          </p>
                                        );
                                      })}
                                    </div>
                                  ) : price ? (
                                    <p className="text-[12px] font-bold leading-none text-center"
                                      style={{ color: isSelected ? '#f0d49a' : '#d4b483' }}>
                                      KWD {fmt(price)}
                                    </p>
                                  ) : (
                                    <div className="h-[12px]" />
                                  )}
                                </div>
                              </div>

                              {/* Selected golden border overlay */}
                              {isSelected && (
                                <div className="absolute inset-0 rounded-2xl pointer-events-none z-20"
                                  style={{ boxShadow: 'inset 0 0 0 2px #c9a96e' }} />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {form.arrangementId && (
                      <div className="mt-2.5 flex items-center gap-2 rounded-xl border px-3 py-2"
                        style={{ borderColor: '#c9a96e33', background: '#c9a96e0a' }}>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: '#c9a96e' }} />
                        <p className="text-xs font-semibold" style={{ color: '#a07840' }}>
                          {form.arrangementName} selected
                        </p>
                      </div>
                    )}

                    {/* Arrangement add-ons — shown only when an arrangement is selected and not a packaged service */}
                    {form.arrangementId && !isPackagedService && (
                      <div className="mt-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Package className="h-3.5 w-3.5 text-amber-500" />
                          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            Room Add-ons
                          </p>
                          {arrAddonsLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                          <span className="ml-auto text-[10px] font-semibold text-muted-foreground/60 uppercase tracking-wider">Optional</span>
                        </div>
                        {!arrAddonsLoading && arrangementAddons.length === 0 && (
                          <p className="text-xs text-muted-foreground italic">No add-ons available for this room</p>
                        )}
                        {arrangementAddons.length > 0 && (
                          <div className="grid grid-cols-2 gap-2">
                            {arrangementAddons.map((addon) => {
                              const checked = form.arrangementAddonIds.includes(addon.id);
                              const arrBlocked = !checked && Boolean(addonDisabledReason(addon));
                              return (
                                <label key={addon.id} title={arrBlocked ? durationMsg : undefined} className={cn(
                                  'flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition',
                                  arrBlocked && 'opacity-45 cursor-not-allowed',
                                  checked
                                    ? 'border-amber-500/40 bg-amber-500/5 text-amber-700 dark:text-amber-300'
                                    : 'border-border bg-muted/20 hover:bg-muted/40',
                                )}>
                                  <input type="checkbox" checked={checked} disabled={arrBlocked} onChange={() => toggleArrAddon(addon.id)}
                                    className="mt-0.5 h-3.5 w-3.5 accent-amber-500 shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-semibold leading-tight">{addon.name}</p>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                      {addon.price && <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">+{fmt(addon.price)} KWD</span>}
                                      {addon.duration_minutes && (
                                        <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                                          <Timer className="h-2.5 w-2.5" />+{addon.duration_minutes}m
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        )}
                        {form.arrangementAddonIds.length > 0 && (() => {
                          const arrAddonTotal    = selectedArrAddons.reduce((s, a) => s + (parseFloat(String(a.price ?? '0')) || 0), 0);
                          const arrAddonDuration = selectedArrAddons.reduce((s, a) => s + (a.duration_minutes ?? 0), 0);
                          return (
                            <div className="mt-2 flex items-center gap-2 rounded-xl border border-amber-200/60 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-800/30 px-3 py-2">
                              <CheckCircle2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              <p className="text-xs text-amber-700 dark:text-amber-300">
                                {arrAddonDuration > 0 && <span className="font-bold">+{arrAddonDuration} min</span>}
                                {arrAddonDuration > 0 && arrAddonTotal > 0 && ' · '}
                                {arrAddonTotal > 0 && <span className="font-bold">+{fmt(arrAddonTotal)} KWD</span>}
                                <span className="font-normal text-amber-600/70"> from room add-ons</span>
                              </p>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {!isPackagedService && (!showRoomAddonsSection || visibleServiceAddons.length > 0) && (
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Package className="h-3.5 w-3.5 text-muted-foreground" />
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Add-on Services</p>
                    </div>
                    {visibleServiceAddons.length === 0 && !servicesLoading && (
                      <p className="text-xs text-muted-foreground italic">No add-ons available for this service</p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      {visibleServiceAddons.map((addon) => {
                        const checked = form.addonIds.includes(addon.id);
                        const addonBlocked = !checked && Boolean(addonDisabledReason(addon));
                        return (
                          <label key={addon.id} title={addonBlocked ? durationMsg : undefined} className={cn(
                            'flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition',
                            addonBlocked && 'opacity-45 cursor-not-allowed',
                            checked ? 'border-primary/40 bg-primary/5 text-primary'
                              : 'border-border bg-muted/20 hover:bg-muted/40',
                          )}>
                            <input type="checkbox" checked={checked} disabled={addonBlocked} onChange={() => toggleAddon(addon.id)}
                              className="mt-0.5 h-3.5 w-3.5 accent-primary shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold leading-tight">{addon.name}</p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                {addon.price && <span className="text-[10px] font-bold text-primary">+{fmt(addon.price)} KWD</span>}
                                {addon.duration_minutes && <span className="text-[10px] text-muted-foreground flex items-center gap-0.5"><Timer className="h-2.5 w-2.5" />+{addon.duration_minutes}m</span>}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    {(addonDuration > 0 || addonTotal > 0) && (
                      <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-200/60 bg-emerald-50/60 dark:bg-emerald-950/20 dark:border-emerald-800/30 px-3 py-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <p className="text-xs text-emerald-700 dark:text-emerald-300">
                          {addonDuration > 0 && <span className="font-bold">+{addonDuration} min</span>}
                          {addonDuration > 0 && addonTotal > 0 && ' · '}
                          {addonTotal > 0 && <span className="font-bold">+{fmt(addonTotal)} KWD</span>}
                          <span className="font-normal text-emerald-600/70"> added by selected add-ons</span>
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── STEP 2: Therapist & Customer ── */}
            {step === 2 && (
              <div className="px-6 py-5 space-y-5">
                {/* Customer */}
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <User className="h-4 w-4 text-primary" />
                    <p className="text-sm font-extrabold">Customer</p>
                  </div>
                  <div className="flex items-center justify-between mb-1">
                    <FLabel>Search &amp; Select Customer *</FLabel>
                    <button
                      type="button"
                      onClick={() => setShowCreateCustomer(true)}
                      title="Create new customer"
                      className="flex items-center gap-1 rounded-lg bg-primary/10 hover:bg-primary/20 border border-primary/20 px-2 py-1 text-[11px] font-bold text-primary transition cursor-pointer"
                    >
                      <UserPlus className="h-3 w-3" />
                      New
                    </button>
                  </div>
                  <SearchDrop<ApiCustomer>
                    value={form.customerSearch}
                    placeholder="Search by name or phone…"
                    loading={customersLoading}
                    items={customers}
                    getKey={(c, idx) => String(c.id ?? (c as any).customer_id ?? (c as any).pk ?? (c as any).uuid ?? idx)}
                    isSelected={(c) => String(c.id ?? (c as any).customer_id ?? (c as any).pk ?? '') === form.customerId}
                    selectedItem={selectedCustomer}
                    icon={User}
                    onSearch={(q) => { setCustomerQuery(q); setForm(p => ({ ...p, customerSearch: q, customerId: '' })); }}
                    onSelect={selectCustomer}
                    onClear={clearCustomer}
                    renderItem={(c) => {
                      const name = (c.full_name ?? [c.first_name, c.last_name].filter(Boolean).join(' ')) || '—';
                      return (
                        <div className="flex items-center gap-3 px-4 py-2.5">
                          <div className="h-9 w-9 shrink-0 rounded-full overflow-hidden ring-2 ring-border shadow-sm">
                            {c.avatar ? <img src={c.avatar} alt={name} className="h-full w-full object-cover" />
                              : <div className="h-full w-full grid place-items-center bg-gradient-to-br from-primary/80 to-accent text-white text-xs font-bold">{name.slice(0, 2).toUpperCase()}</div>}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold truncate">{name}</p>
                            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                              {c.phone_number && <span className="flex items-center gap-0.5"><Phone className="h-2.5 w-2.5" /> {c.phone_number}</span>}
                              {c.email && <span className="flex items-center gap-0.5 truncate"><Mail className="h-2.5 w-2.5" /> {c.email}</span>}
                            </div>
                          </div>
                          {String(c.id ?? (c as any).customer_id ?? (c as any).pk ?? '') === form.customerId && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />}
                        </div>
                      );
                    }}
                  />
                  {selectedCustomer && (
                    <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-200/60 bg-emerald-50/60 dark:bg-emerald-950/20 dark:border-emerald-800/30 px-3 py-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {([selectedCustomer.first_name, selectedCustomer.last_name].filter(Boolean).join(' ')) || selectedCustomer.full_name || 'Customer'} selected
                        {selectedCustomer.phone_number && <span className="font-normal text-emerald-600/70"> · {selectedCustomer.phone_number}</span>}
                      </p>
                    </div>
                  )}
                </div>

                {/* Notes */}
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                    <FLabel>Notes</FLabel>
                  </div>
                  <textarea
                    value={form.notes}
                    onChange={(e) => setForm(p => ({ ...p, notes: e.target.value }))}
                    placeholder="Any special instructions or notes…"
                    rows={3}
                    className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/50 resize-none"
                  />
                </div>

              </div>
            )}

            {/* ── STEP 3: Payment Option ── */}
            {step === 3 && (
              <div className="px-6 py-5 space-y-5">
                <div>
                  <h3 className="text-sm font-extrabold text-foreground mb-1">Select Payment Option</h3>
                  <p className="text-xs text-muted-foreground">
                    Choose how the customer will settle this booking.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <label
                    className={cn(
                      'relative flex flex-col justify-between rounded-2xl border-2 p-4 cursor-pointer transition select-none',
                      paymentOption === 'pay_on_branch'
                        ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 shadow-sm'
                        : 'border-border bg-muted/20 hover:bg-muted/40'
                    )}
                  >
                    <input
                      type="radio"
                      name="ts-payment-option"
                      value="pay_on_branch"
                      checked={paymentOption === 'pay_on_branch'}
                      onChange={() => setPaymentOption('pay_on_branch')}
                      className="sr-only"
                    />
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="grid h-8 w-8 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          <Store className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-extrabold text-foreground">Pay on Branch</p>
                          <span className="inline-flex items-center rounded-full bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            In-person payment
                          </span>
                        </div>
                      </div>
                      <div className={cn(
                        'h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0',
                        paymentOption === 'pay_on_branch' ? 'border-amber-500' : 'border-muted-foreground/30'
                      )}>
                        {paymentOption === 'pay_on_branch' && (
                          <div className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Booking will be confirmed immediately. The customer will pay at the branch counter when arriving or completing their appointment.
                    </p>
                  </label>

                  <label
                    className={cn(
                      'relative flex flex-col justify-between rounded-2xl border-2 p-4 cursor-pointer transition select-none',
                      paymentOption === 'pay_now'
                        ? 'border-primary bg-primary/5 dark:bg-primary/10 shadow-sm'
                        : 'border-border bg-muted/20 hover:bg-muted/40'
                    )}
                  >
                    <input
                      type="radio"
                      name="ts-payment-option"
                      value="pay_now"
                      checked={paymentOption === 'pay_now'}
                      onChange={() => setPaymentOption('pay_now')}
                      className="sr-only"
                    />
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="grid h-8 w-8 place-items-center rounded-xl bg-primary/10 text-primary">
                          <CreditCard className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-extrabold text-foreground">Pay Now</p>
                          <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                            Payment Link
                          </span>
                        </div>
                      </div>
                      <div className={cn(
                        'h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0',
                        paymentOption === 'pay_now' ? 'border-primary' : 'border-muted-foreground/30'
                      )}>
                        {paymentOption === 'pay_now' && (
                          <div className="h-2.5 w-2.5 rounded-full bg-primary" />
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Confirm booking and immediately open the payment link creator. Choose provider (MyFatoorah, etc.) and share link with customer.
                    </p>
                  </label>
                </div>

                {/* Summary card before submitting */}
                <div className="rounded-2xl border border-border/70 bg-card shadow-xs overflow-hidden divide-y divide-border/40">
                  {/* Card Header */}
                  <div className="flex items-center justify-between px-4 py-2.5 bg-muted/40">
                    <div className="flex items-center gap-2">
                      <Receipt className="h-4 w-4 text-primary" />
                      <span className="text-xs font-extrabold uppercase tracking-wider text-foreground">Booking Summary</span>
                    </div>
                    <span className="text-[11px] font-bold text-muted-foreground">
                      {selectedServices.length} {selectedServices.length === 1 ? 'Service' : 'Services'} · {totalDuration} min
                    </span>
                  </div>

                  {/* Services List */}
                  <div className="divide-y divide-border/30">
                    {selectedServices.map((svc, idx) => {
                      const price = priceOfService(svc, idx);
                      const sImg = getServiceImageUrl(svc);
                      return (
                        <div key={svc.id || idx} className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/10 transition">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted/20">
                              {sImg ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={sImg}
                                  alt=""
                                  className="h-full w-full object-cover"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = 'none';
                                    const fallback = (e.target as HTMLElement).parentElement?.querySelector('.summary-svc-fallback');
                                    if (fallback) fallback.classList.remove('hidden');
                                  }}
                                />
                              ) : null}
                              <div className={cn(
                                "summary-svc-fallback grid h-full w-full place-items-center bg-primary/10 text-primary",
                                sImg ? "hidden" : ""
                              )}>
                                <Scissors className="h-3.5 w-3.5" />
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {selectedServices.length > 1 && (
                                  <span className="rounded bg-primary/10 text-primary px-1.5 py-0.5 text-[9px] font-black shrink-0">
                                    #{idx + 1}
                                  </span>
                                )}
                                <p className="text-xs font-bold text-foreground truncate">{svc.name}</p>
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                {svc.duration_minutes ?? 60} min{svc.category ? ` · ${svc.category}` : ''}
                              </p>
                            </div>
                          </div>
                          <p className="text-xs font-extrabold text-foreground shrink-0 ml-3">
                            {fmt(price)} <span className="text-[10px] font-semibold text-muted-foreground">KWD</span>
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add-ons List (if any selected) */}
                  {allSelectedAddons.length > 0 && (
                    <div className="bg-primary/[0.02] px-4 py-2.5 border-t border-border/40">
                      <div className="flex items-center justify-between mb-1.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-primary flex items-center gap-1.5">
                          <Package className="h-3 w-3" />
                          <span>Add-ons ({allSelectedAddons.length})</span>
                        </p>
                        <span className="text-[11px] font-extrabold text-primary">+{fmt(addonTotal)} KWD</span>
                      </div>
                      <div className="space-y-1">
                        {allSelectedAddons.map((addon) => (
                          <div key={addon.id} className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-muted/30 border border-border/30">
                            <div className="flex items-center gap-2 min-w-0">
                              <Sparkles className="h-3 w-3 text-primary shrink-0" />
                              <span className="text-xs font-medium text-foreground truncate">{addon.name}</span>
                              {addon.duration_minutes ? (
                                <span className="text-[10px] text-muted-foreground font-semibold shrink-0">
                                  (+{addon.duration_minutes} min)
                                </span>
                              ) : null}
                            </div>
                            <span className="text-xs font-bold text-foreground shrink-0 ml-2">
                              +{fmt(addon.price ?? 0)} KWD
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Extra Time (if selected) */}
                  {form.extraMinutes > 0 && (
                    <div className="flex items-center justify-between px-4 py-2.5 bg-amber-500/[0.04] border-t border-border/40">
                      <div className="flex items-center gap-2.5">
                        <div className="grid h-6 w-6 place-items-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          <Timer className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-foreground">Extra Time</p>
                          <p className="text-[10px] text-muted-foreground">+{form.extraMinutes} minutes duration</p>
                        </div>
                      </div>
                      <p className="text-xs font-extrabold text-foreground shrink-0">
                        +{fmt(extraMinutesPrice)} <span className="text-[10px] font-semibold text-muted-foreground">KWD</span>
                      </p>
                    </div>
                  )}

                  {/* Customer & Appointment Schedule */}
                  <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/40 bg-muted/20">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="grid h-6 w-6 place-items-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 shrink-0">
                        <User className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">
                          {selectedCustomer ? (([selectedCustomer.first_name, selectedCustomer.last_name].filter(Boolean).join(' ')) || selectedCustomer.full_name) : 'Customer'}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">{selectedCustomer?.phone_number || 'No phone'}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 pl-3">
                      <p className="text-xs font-bold text-foreground">{date}</p>
                      <p className="text-[11px] text-muted-foreground font-semibold">{timeSlot}</p>
                    </div>
                  </div>

                  {/* Assigned Therapist(s) */}
                  <div className="border-t border-border/40 bg-card">
                    <div className="flex items-center justify-between px-4 py-2 bg-muted/30">
                      <div className="flex items-center gap-2">
                        <Users className="h-3.5 w-3.5 text-primary" />
                        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Assigned Therapist{form.secondaryTherapistId ? 's (2)' : ' (1)'}
                        </span>
                      </div>
                      {needsDualTherapist && !form.secondaryTherapistId ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">
                          <AlertCircle className="h-2.5 w-2.5" />
                          1 therapist (single)
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">
                          {form.secondaryTherapistId ? 'Double occupancy' : 'Single therapist'}
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-border/30">
                      {/* Primary Therapist */}
                      <div className="flex items-center justify-between px-4 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative h-8 w-8 shrink-0 rounded-full overflow-hidden ring-1.5 ring-primary/30 shadow-xs bg-muted">
                            {activeThImg ? (
                              <img src={activeThImg} alt={activeThDisplayName} className="h-full w-full object-cover" />
                            ) : (
                              <div className="h-full w-full grid place-items-center bg-gradient-to-br from-primary/80 to-accent text-white text-[11px] font-bold">
                                {activeThDisplayName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-bold text-foreground truncate">{activeThDisplayName}</p>
                              <span className="text-[9px] font-bold rounded-full bg-primary/10 text-primary px-1.5 py-0.2">
                                {form.secondaryTherapistId ? 'Therapist 1' : 'Therapist'}
                              </span>
                            </div>
                            {activeThSpec && <p className="text-[10px] text-muted-foreground truncate">{activeThSpec}</p>}
                          </div>
                        </div>

                        {Boolean(form.secondaryTherapistId) && (
                          <button
                            type="button"
                            onClick={removePrimaryTherapist}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 px-2 py-1 rounded-md transition border border-rose-200 dark:border-rose-900/50"
                            title="Remove this therapist and keep only Therapist 2"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>

                      {/* Secondary Therapist (if assigned) */}
                      {Boolean(form.secondaryTherapistId) && (() => {
                        const t2Name = selectedSecondaryTherapist
                          ? ((selectedSecondaryTherapist.full_name ?? [selectedSecondaryTherapist.first_name, selectedSecondaryTherapist.last_name].filter(Boolean).join(' ')) || 'Therapist 2')
                          : form.secondaryTherapistSearch || 'Therapist 2';
                        const t2Img = selectedSecondaryTherapist?.avatar ?? selectedSecondaryTherapist?.photo_url;
                        const t2Spec = selectedSecondaryTherapist?.specialties?.[0]?.name ?? selectedSecondaryTherapist?.specialization ?? '';
                        return (
                          <div className="flex items-center justify-between px-4 py-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="relative h-8 w-8 shrink-0 rounded-full overflow-hidden ring-1.5 ring-rose-400/30 shadow-xs bg-muted">
                                {t2Img ? (
                                  <img src={t2Img} alt={t2Name} className="h-full w-full object-cover" />
                                ) : (
                                  <div className="h-full w-full grid place-items-center bg-gradient-to-br from-rose-500 to-amber-500 text-white text-[11px] font-bold">
                                    {t2Name.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-bold text-foreground truncate">{t2Name}</p>
                                  <span className="text-[9px] font-bold rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 px-1.5 py-0.2">
                                    Therapist 2
                                  </span>
                                </div>
                                {t2Spec && <p className="text-[10px] text-muted-foreground truncate">{t2Spec}</p>}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={removeSecondaryTherapist}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 px-2 py-1 rounded-md transition border border-rose-200 dark:border-rose-900/50"
                              title="Remove second therapist and proceed with single therapist"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                        );
                      })()}

                      {/* Re-add button if couple/double room has only 1 therapist */}
                      {needsDualTherapist && !form.secondaryTherapistId && (
                        <div className="flex items-center justify-between px-4 py-2 bg-amber-500/[0.04]">
                          <span className="text-[11px] text-amber-700 dark:text-amber-300">
                            Booking with 1 therapist for couple/double room
                          </span>
                          {secondaryTherapistPool.length > 0 && (
                            <button
                              type="button"
                              onClick={readdSecondaryTherapist}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:text-primary/80 hover:bg-primary/10 px-2 py-1 rounded-md transition border border-primary/30"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Re-add 2nd Therapist</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Price Breakdown & Total Payable */}
                  <div className="px-4 py-3 bg-muted/40 border-t border-border/40 space-y-2.5">
                    {(allSelectedAddons.length > 0 || form.extraMinutes > 0) && (
                      <div className="space-y-1 pb-2 border-b border-border/40 text-xs">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Services ({selectedServices.length}):</span>
                          <span className="font-semibold text-foreground">{fmt(servicePrice)} KWD</span>
                        </div>
                        {allSelectedAddons.length > 0 && (
                          <div className="flex justify-between text-muted-foreground">
                            <span>Add-ons ({allSelectedAddons.length}):</span>
                            <span className="font-semibold text-primary">+{fmt(addonTotal)} KWD</span>
                          </div>
                        )}
                        {form.extraMinutes > 0 && (
                          <div className="flex justify-between text-muted-foreground">
                            <span>Extra Time (+{form.extraMinutes} min):</span>
                            <span className="font-semibold text-amber-600 dark:text-amber-400">+{fmt(extraMinutesPrice)} KWD</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Subtotal */}
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-muted-foreground uppercase tracking-wider">Subtotal</span>
                      <span className="font-extrabold text-foreground">{fmt(subtotalPrice)} <span className="text-[10px] font-semibold text-muted-foreground">KWD</span></span>
                    </div>

                    {/* Discount Amount Field */}
                    {allowDiscount && (
                      <DiscountControl
                        idPrefix="ts-discount"
                        subtotal={subtotalPrice}
                        currency="KWD"
                        discount={discount}
                        onDiscountChange={setDiscount}
                        discountRequestedBy={discountRequestedBy}
                        onDiscountRequestedByChange={setDiscountRequestedBy}
                        previewItems={[
                          ...selectedServices.map((s) => ({
                            label: s.name,
                            price: parseFloat(String((s as any).effective_price ?? (s as any).base_price ?? (s as any).price ?? 0)) || 0,
                          })),
                          ...selectedAddons.map((a) => ({
                            label: `Add-on: ${a.name}`,
                            price: parseFloat(String((a as any).price ?? 0)) || 0,
                          })),
                          ...(extraMinutesPrice > 0
                            ? [{ label: `Extra Time (${form.extraMinutes} min)`, price: extraMinutesPrice }]
                            : []),
                        ]}
                      />
                    )}

                    {/* Total Amount */}
                    <div className="flex items-center justify-between pt-2 border-t border-border/40">
                      <div>
                        <span className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground block">Total Amount</span>
                        {discountAmount > 0 && (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                            Discount of {fmt(discountAmount)} KWD applied
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-base font-black text-primary">{fmt(totalPrice)}</span>
                        <span className="text-xs font-bold text-primary ml-1">KWD</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 4: Confirmation ── */}
            {step === 4 && bookingResult && (() => {
              const r            = bookingResult as Record<string, unknown>;
              const bookingNum   = String(r.booking_number ?? '').replace('undefined', '').replace('null', '');
              const ref          = String(r.bookings_id ?? r.reference_number ?? r.booking_number ?? r.id ?? r.booking_id ?? r.pk ?? '—')
                .replace('undefined', '—').replace('null', '—');
              const sName = (r.service_name ?? selectedService?.name ?? '—') as string;
              const tName = snapTherapistName || 'Not assigned';
              const cName = snapCustomerName  || '—';
              return (
                <div className="px-6 py-5 space-y-4">
                  {/* ── Booking created / cancelled banner ── */}
                  {cancelBookingDone ? (
                    <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-rose-500/10 to-rose-400/5 border border-rose-300/40 dark:border-rose-700/30 px-4 py-3">
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-500/15">
                        <X className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-rose-700 dark:text-rose-300">Booking Cancelled</p>
                        <p className="text-[11px] text-rose-600/70 dark:text-rose-400/70 font-mono truncate">Ref: {ref}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-500/10 to-emerald-400/5 border border-emerald-300/40 dark:border-emerald-700/30 px-4 py-3">
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/15">
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">Booking Created Successfully</p>
                        <div className="flex items-center gap-3 flex-wrap mt-0.5">
                          <p className="text-[11px] text-emerald-600/70 dark:text-emerald-400/70 font-mono">Ref: {ref}</p>
                          {bookingNum && (
                            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300/40">
                              <Hash className="h-2.5 w-2.5" />
                              {bookingNum}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── Service & Arrangement ── */}
                  <div className="rounded-2xl border border-border/60 bg-muted/20 divide-y divide-border/40">
                    {selectedServices.length > 1 ? (
                      <div className="px-4 py-3">
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Services ({selectedServices.length})
                          </p>
                          <span className="text-xs font-bold text-primary">{fmt(servicePrice)} KWD</span>
                        </div>
                        <div className="space-y-1.5">
                          {selectedServices.map((svc, idx) => {
                            const p = priceOfService(svc, idx);
                            return (
                              <div key={svc.id || idx} className="flex items-center justify-between text-xs py-0.5">
                                <div className="flex items-center gap-2 min-w-0">
                                  <Scissors className="h-3 w-3 text-primary shrink-0" />
                                  <span className="font-semibold text-foreground truncate flex items-center gap-1.5">
                                    {selectedServices.length > 1 && (
                                      <span className="rounded bg-primary/10 text-primary px-1.5 py-0.5 text-[9px] font-black shrink-0">
                                        #{idx + 1}
                                      </span>
                                    )}
                                    {svc.name}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground shrink-0">({svc.duration_minutes ?? 60}m)</span>
                                </div>
                                <span className="font-semibold text-foreground shrink-0 ml-2">{fmt(p)} KWD</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-3 px-4 py-3">
                        <Scissors className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Service</p>
                          <p className="text-sm font-semibold truncate">{sName}</p>
                          {selectedService?.category && <p className="text-[11px] text-muted-foreground">{selectedService.category} · {selectedService.duration_minutes ?? 60} min</p>}
                        </div>
                        <p className="shrink-0 text-sm font-extrabold text-primary">{fmt(servicePrice)} KWD</p>
                      </div>
                    )}

                    {form.extraMinutes > 0 && (
                      <div className="flex items-start gap-3 px-4 py-3">
                        <Timer className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-500" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Extra Time</p>
                          <p className="text-xs font-semibold">+{form.extraMinutes} minutes</p>
                        </div>
                        <p className="shrink-0 text-xs font-bold text-amber-600 dark:text-amber-400">+{fmt(extraMinutesPrice)} KWD</p>
                      </div>
                    )}

                    {form.arrangementId && (
                      <div className="flex items-start gap-3 px-4 py-3">
                        <div className="h-3.5 w-3.5 mt-0.5 shrink-0 rounded-sm flex items-center justify-center" style={{ background: '#c9a96e22' }}>
                          <span className="text-[8px] font-black" style={{ color: '#c9a96e' }}>R</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Room / Arrangement</p>
                          <p className="text-xs font-semibold break-words whitespace-normal">{form.arrangementName}</p>
                        </div>
                      </div>
                    )}

                    <div className="flex items-start gap-3 px-4 py-3">
                      <CalendarDays className="h-3.5 w-3.5 mt-0.5 shrink-0 text-sky-500" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Branch</p>
                        <p className="text-xs font-semibold truncate">{branchName}</p>
                      </div>
                    </div>

                    {allSelectedAddons.length > 0 && (
                      <div className="flex items-start gap-3 px-4 py-3">
                        <Package className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary/70" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Add-ons</p>
                          {allSelectedAddons.map(a => (
                            <div key={a.id} className="flex items-center justify-between">
                              <p className="text-[11px] font-medium truncate">{a.name}</p>
                              {a.price && <p className="text-[11px] font-bold text-primary shrink-0 ml-2">+{fmt(a.price)} KWD</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── Therapist & Customer ── */}
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: 'Therapist', name: tName, img: snapTherapistImg, grad: 'from-primary/80 to-accent' },
                      { label: 'Customer',  name: cName, img: snapCustomerImg,  grad: 'from-primary/70 to-accent' },
                    ].map(({ label, name, img, grad }) => (
                      <div key={label} className="rounded-2xl border border-border/60 bg-muted/20 px-4 py-3 flex items-center gap-3">
                        <div className="relative h-9 w-9 shrink-0 rounded-full overflow-hidden ring-2 ring-border shadow-sm">
                          {img ? <img src={img} alt={name} className="h-full w-full object-cover" />
                            : <div className={cn('h-full w-full grid place-items-center bg-gradient-to-br text-white text-xs font-bold', grad)}>
                                {name.slice(0, 2).toUpperCase()}
                              </div>}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
                          <p className="text-xs font-semibold truncate">{name}</p>
                          {label === 'Customer' && snapCustomerPhone && <p className="text-[10px] text-muted-foreground">{snapCustomerPhone}</p>}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* ── Date / Time / Total ── */}
                  <div className="flex items-center gap-3 rounded-2xl border border-border/60 bg-muted/20 px-4 py-3">
                    <CalendarDays className="h-4 w-4 shrink-0 text-primary" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold">{date}</p>
                      <p className="text-[11px] text-muted-foreground">{timeSlot} · {totalDuration} min total</p>
                    </div>
                    <div className="text-right shrink-0 border-l border-border/40 pl-3">
                      <p className="text-[10px] text-muted-foreground">
                        Subtotal: {fmt(subtotalPrice)}
                        {discountAmount > 0 ? ` · Discount: -${fmt(discountAmount)}` : ''}
                      </p>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Total</p>
                      <p className="text-base font-black text-primary leading-none">
                        {fmt(totalPrice)} <span className="text-[10px] font-semibold">KWD</span>
                      </p>
                    </div>
                  </div>

                  {/* ── Payment link (gateway) ── */}
                  {paymentMethod === 'payment_link' && bookingId && !cancelBookingDone && (
                    <PaymentLinkPanel
                      targetType="booking"
                      targetId={bookingId}
                      customerPhone={snapCustomerPhone}
                      customerName={snapCustomerName}
                      autoCreate
                      onPaid={() => onSuccess?.()}
                    />
                  )}

                  {/* ── Attached Invoice & Transaction Details ── */}
                  {(transactionRefId || invoiceId || (bookingResult as Record<string, any>)?.transaction_id) && (
                    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                          <p className="text-xs font-extrabold text-foreground">Attached Invoice &amp; Payment Record</p>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20">
                          {paymentProvider || 'Completed'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2 rounded-xl bg-card border border-border/60">
                          <span className="text-[10px] text-muted-foreground uppercase font-bold block">Transaction / Ref ID</span>
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 truncate block">
                            {transactionRefId || String((bookingResult as Record<string, any>)?.transaction_id ?? '—')}
                          </span>
                        </div>
                        <div className="p-2 rounded-xl bg-card border border-border/60">
                          <span className="text-[10px] text-muted-foreground uppercase font-bold block">Invoice ID</span>
                          <span className="font-mono font-bold text-foreground truncate block">
                            {invoiceId || String((bookingResult as Record<string, any>)?.invoice_number ?? (bookingResult as Record<string, any>)?.invoice_id ?? 'INV/2026/00001')}
                          </span>
                        </div>
                      </div>
                      {receiptImage && (
                        <div className="flex items-center gap-2.5 pt-1 text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                          <img
                            src={receiptImage}
                            alt="Receipt"
                            className="h-8 w-8 rounded-lg object-cover border border-emerald-500/30 shadow-xs"
                          />
                          <span>Scanned receipt attached to invoice record</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── Cancel error feedback ── */}
                  {cancelBookingError && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5">
                      <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                      <p className="text-xs text-destructive">{cancelBookingError}</p>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ── STEP 5: Payment Form ── */}
            {step === 5 && (() => {
              const payFormValid =
                paymentForm.invoice_id.trim() !== '' &&
                paymentForm.transaction_date.trim() !== '' &&
                paymentForm.total_amount.trim() !== '' &&
                paymentForm.received_by.trim() !== '';
              return (
                <div className="px-6 py-5 space-y-5">
                  {/* Header */}
                  <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-primary/10 to-accent/5 border border-primary/20 px-4 py-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15">
                      <CreditCard className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-extrabold text-foreground">Payment Details</p>
                      <p className="text-[11px] text-muted-foreground">Enter the KNET transaction information to confirm payment</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Total Due</p>
                      <p className="text-base font-black text-primary leading-none">{fmt(totalPrice)} <span className="text-[10px] font-semibold">KWD</span></p>
                    </div>
                  </div>

                  {/* Payment fields grid — matching design */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                    {/* Order Number (Invoice ID) */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Order Number (Invoice ID) <span className="text-destructive">*</span>
                      </p>
                      <div className="relative flex items-center">
                        <DollarSign className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground/60" />
                        <input
                          type="text"
                          id="pay-invoice-id"
                          value={paymentForm.invoice_id}
                          onChange={e => updatePaymentField('invoice_id')(e.target.value)}
                          placeholder="e.g. ORD-00123"
                          className="h-10 w-full rounded-xl border border-border bg-muted/30 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/40"
                        />
                      </div>
                    </div>

                    {/* Transaction Date */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Transaction Date <span className="text-destructive">*</span>
                      </p>
                      <div className="relative flex items-center">
                        <Calendar className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground/60" />
                        <input
                          type="datetime-local"
                          id="pay-transaction-date"
                          value={paymentForm.transaction_date}
                          onChange={e => updatePaymentField('transaction_date')(e.target.value)}
                          className="h-10 w-full rounded-xl border border-border bg-muted/30 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 text-foreground"
                        />
                      </div>
                    </div>

                    {/* Amount Paid */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Amount Paid <span className="text-destructive">*</span>
                      </p>
                      <div className="relative flex items-center">
                        <CreditCard className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground/60" />
                        <input
                          type="text"
                          id="pay-total-amount"
                          value={paymentForm.total_amount}
                          onChange={e => updatePaymentField('total_amount')(e.target.value)}
                          placeholder={`e.g. ${fmt(totalPrice)}`}
                          className="h-10 w-full rounded-xl border border-border bg-muted/30 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/40"
                        />
                      </div>
                    </div>

                    {/* Trace ID */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Trace ID
                      </p>
                      <div className="relative flex items-center">
                        <Hash className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground/60" />
                        <input
                          type="text"
                          id="pay-trace-id"
                          value={paymentForm.trace_id}
                          onChange={e => updatePaymentField('trace_id')(e.target.value)}
                          placeholder="Transaction trace ID"
                          className="h-10 w-full rounded-xl border border-border bg-muted/30 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/40"
                        />
                      </div>
                    </div>

                    {/* KNET Ref ID */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        KNET Ref ID
                      </p>
                      <div className="relative flex items-center">
                        <Fingerprint className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground/60" />
                        <input
                          type="text"
                          id="pay-reference-id"
                          value={paymentForm.reference_id}
                          onChange={e => updatePaymentField('reference_id')(e.target.value)}
                          placeholder="KNET reference ID"
                          className="h-10 w-full rounded-xl border border-border bg-muted/30 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/40"
                        />
                      </div>
                    </div>

                    {/* Received By */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Received By <span className="text-destructive">*</span>
                      </p>
                      <div className="relative flex items-center">
                        <User className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground/60" />
                        <input
                          type="text"
                          id="pay-received-by"
                          value={paymentForm.received_by}
                          onChange={e => updatePaymentField('received_by')(e.target.value)}
                          placeholder="Staff name or ID"
                          className="h-10 w-full rounded-xl border border-border bg-muted/30 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/40"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Success / Error banners */}
                  {confirmPaymentSuccess && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-emerald-300/40 bg-emerald-50/60 dark:bg-emerald-950/20 px-4 py-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        Payment confirmed — booking status updated to Confirmed.
                      </p>
                    </div>
                  )}
                  {confirmPaymentError && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5">
                      <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                      <p className="text-xs text-destructive">{confirmPaymentError}</p>
                    </div>
                  )}

                  {/* Required-field note */}
                  {!payFormValid && (
                    <p className="text-[10px] text-muted-foreground italic">
                      <span className="text-destructive">*</span> Required fields must be filled to confirm payment.
                    </p>
                  )}
                </div>
              );
            })()}
          </form>
        </div>

        {/* Fixed footer */}
        <div className="shrink-0 border-t border-border/40 bg-card">
          <div className="border-b border-border/40 bg-muted/30 px-6 py-3">
            {!selectedService ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground italic">
                <DollarSign className="h-3.5 w-3.5" /> Select a service to see pricing
              </div>
            ) : (
              <div className="flex items-center gap-0">
                <div className="flex flex-col min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1"><Scissors className="h-2.5 w-2.5" />Service</p>
                  <p className="text-xs font-semibold">{fmt(servicePrice)} KWD</p>
                  <p className="text-[10px] text-muted-foreground truncate">{selectedServices.length > 1 ? `${selectedServices.length} services` : selectedService.name}</p>
                </div>
                {addonTotal > 0 && (<>
                  <div className="w-px self-stretch bg-border/60 mx-3" />
                  <div className="flex flex-col min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1"><Package className="h-2.5 w-2.5" />Add-ons</p>
                    <p className="text-xs font-semibold text-primary">+{fmt(addonTotal)} KWD</p>
                    <p className="text-[10px] text-muted-foreground">{form.addonIds.length + form.arrangementAddonIds.length} selected</p>
                  </div>
                </>)}
                {extraMinutesPrice > 0 && (<>
                  <div className="w-px self-stretch bg-border/60 mx-3" />
                  <div className="flex flex-col min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1"><Timer className="h-2.5 w-2.5" />Extra</p>
                    <p className="text-xs font-semibold text-primary">+{fmt(extraMinutesPrice)} KWD</p>
                    <p className="text-[10px] text-muted-foreground">+{form.extraMinutes} min</p>
                  </div>
                </>)}
                <div className="w-px self-stretch bg-border/60 mx-3" />
                <div className="flex flex-col items-end shrink-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1"><Clock className="h-2.5 w-2.5" />Duration</p>
                  <p className="text-xs font-bold text-foreground">{totalDuration} min</p>
                </div>
                <div className="w-px self-stretch bg-border/60 mx-3" />
                <div className="flex flex-col items-end shrink-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Total</p>
                  <p className="text-lg font-black text-primary leading-none">{fmt(totalPrice)}</p>
                  <p className="text-[10px] font-semibold text-muted-foreground">KWD</p>
                </div>
              </div>
            )}
          </div>
          <div className="px-6 py-3 space-y-3">
            {submitError && step < 4 && (
              <div className="flex items-center gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" /><span>{formatBookingErrorMessage(submitError).message}</span>
              </div>
            )}
            <div className="flex gap-2">
              {step === 1 && (<>
                <button type="button" onClick={onClose}
                  className="rounded-xl border border-border/60 bg-muted/40 px-5 py-2.5 text-sm font-semibold hover:bg-muted transition">
                  Cancel
                </button>
                <button type="button" onClick={goNext}
                  disabled={!form.serviceId || !form.arrangementId}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary/90 transition disabled:opacity-60 disabled:cursor-not-allowed">
                  Next: Customer <ChevronRight className="h-4 w-4" />
                </button>
              </>)}
              {step === 2 && (<>
                <button type="button" onClick={goBack}
                  className="flex items-center gap-1.5 rounded-xl border border-border/60 bg-muted/40 px-4 py-2.5 text-sm font-semibold hover:bg-muted transition cursor-pointer">
                  <ChevronLeft className="h-4 w-4" /> Back
                </button>
                <button type="button" onClick={goNextToStep3}
                  disabled={!form.customerId}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary/90 transition disabled:opacity-60 disabled:cursor-not-allowed">
                  Next: Payment <ChevronRight className="h-4 w-4" />
                </button>
              </>)}
              {step === 3 && (<>
                <button type="button" onClick={goBackFromStep3}
                  className="flex items-center gap-1.5 rounded-xl border border-border/60 bg-muted/40 px-4 py-2.5 text-sm font-semibold hover:bg-muted transition cursor-pointer">
                  <ChevronLeft className="h-4 w-4" /> Back
                </button>
                <button type="submit" form="ts-booking-form"
                  disabled={submitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary/90 transition disabled:opacity-60 disabled:cursor-not-allowed">
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {submitting ? 'Confirming…' : 'Confirm Booking'}
                </button>
              </>)}
              {step === 4 && (<>
                <button type="button" onClick={onClose}
                  className="rounded-xl border border-border/60 bg-muted/40 px-5 py-2.5 text-sm font-semibold hover:bg-muted transition">
                  Close
                </button>
                {createdBookingInfo && (
                  <button type="button" onClick={() => setShowMakePayment(true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm font-bold text-primary hover:bg-primary/20 transition cursor-pointer">
                    <Link2 className="h-4 w-4" />
                    Payment Link
                  </button>
                )}
                {!cancelBookingDone && (
                  <button
                    type="button"
                    onClick={handleCancelBooking}
                    disabled={cancellingBooking || !canCancel}
                    title={!canCancel ? (cancellationEligibility.reason || undefined) : undefined}
                    className={cn(
                      'inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold shadow-sm transition',
                      !canCancel
                        ? 'border border-border/60 bg-muted/50 text-muted-foreground/50 cursor-not-allowed shadow-none'
                        : cancellingBooking
                          ? 'bg-rose-400 cursor-wait opacity-80 text-white'
                          : 'bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 active:scale-[0.98] text-white cursor-pointer'
                    )}
                  >
                    {cancellingBooking ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                    {cancellingBooking ? 'Cancelling…' : 'Cancel Booking'}
                  </button>
                )}
                {!cancelBookingDone && (
                  <button type="button" onClick={() => setStep(5)}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary/90 transition">
                    <CreditCard className="h-4 w-4" />
                    Confirm Payment
                  </button>
                )}
              </>)}
              {step === 5 && (<>
                <button type="button" onClick={() => { setStep(4); setConfirmPaymentError(null); }}
                  className="flex items-center gap-1.5 rounded-xl border border-border/60 bg-muted/40 px-4 py-2.5 text-sm font-semibold hover:bg-muted transition">
                  <ChevronLeft className="h-4 w-4" /> Back
                </button>
                <button
                  type="button"
                  id="confirm-payment-btn"
                  onClick={handleConfirmPayment}
                  disabled={confirmingPayment || confirmPaymentSuccess ||
                    !paymentForm.invoice_id.trim() ||
                    !paymentForm.transaction_date.trim() ||
                    !paymentForm.total_amount.trim() ||
                    !paymentForm.received_by.trim()
                  }
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 transition disabled:opacity-60 disabled:cursor-not-allowed">
                  {confirmingPayment ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {confirmingPayment ? 'Confirming…' : confirmPaymentSuccess ? 'Payment Confirmed ✓' : 'Confirm Payment'}
                </button>
              </>)}
            </div>
          </div>
        </div>
      </div>
    </div>



      {/* ── Quick-add new customer ── */}
      {showCreateCustomer && (
        <CreateCustomerModal
          authHeader={authHeader}
          onCreated={handleCustomerCreated}
          onClose={() => setShowCreateCustomer(false)}
        />
      )}

      {/* ── Payment Reference & Receipt Scan Modal ── */}
      {paymentProvider && (
        <PaymentReferenceModal
          isOpen={showPaymentRefModal}
          onClose={() => setShowPaymentRefModal(false)}
          paymentProvider={paymentProvider}
          totalAmount={totalPrice}
          currency="KWD"
          initialTransactionId={transactionRefId}
          initialReceiptImage={receiptImage}
          initialNotes={receiptNotes}
          onConfirm={(data) => {
            setTransactionRefId(data.transactionId);
            setReceiptImage(data.receiptImage);
            if (data.notes) setReceiptNotes(data.notes);
            setShowPaymentRefModal(false);
            setSubmitError(null);
          }}
        />
      )}

      {/* ── Booking Receipt Modal Preview & Print ── */}
      {showReceiptModal && bookingResult && (
        <BookingReceiptModal
          data={{
            bookingNumber: String(bookingResult.booking_number ?? ''),
            reference: String(bookingResult.reference_number ?? bookingResult.booking_number ?? bookingId ?? ''),
            invoiceNumber: invoiceId || (bookingResult.invoice_number as string) || (bookingResult.invoice_id as string) || null,
            customerName: snapCustomerName || 'Customer',
            customerPhone: snapCustomerPhone || null,
            customerEmail: selectedCustomer?.email || null,
            branchName: branchName || null,
            arrangementName: form.arrangementName || null,
            therapistName: snapTherapistName || therapistName,
            serviceName: selectedService?.name || null,
            serviceCategory: selectedService?.category || null,
            servicePrice: servicePrice,
            services: selectedServices.map((sv, i) => ({
              name: sv.name,
              category: sv.category ?? null,
              price: priceOfService(sv, i),
              duration: sv.duration_minutes ?? 60,
              therapistName: snapTherapistName || therapistName,
              arrangementName: form.arrangementName || null,
            })),
            isPackageBooking: isPackagedService,
            packagePrice: isPackagedService ? servicePrice : null,
            appointmentDate: date,
            timeSlot: timeSlot,
            totalDuration: totalDuration,
            currency: 'KWD',
            subtotal: subtotalPrice,
            discount: discountAmount,
            totalAmount: totalPrice,
            status: 'confirmed',
            paymentStatus: 'paid',
            paymentMethod: paymentMethod === 'completed' ? (paymentProvider ?? 'completed') : 'on_branch',
            paymentProvider: paymentProvider ?? null,
            transactionId: transactionRefId || (bookingResult.transaction_id as string) || null,
            referenceId: transactionRefId || (bookingResult.reference_id as string) || null,
            paidAt: new Date().toISOString(),
            notes: form.notes || null,
          }}
          onClose={() => setShowReceiptModal(false)}
        />
      )}

      {/* Formatted Error Alert Popup */}
      <BookingErrorAlertModal
        error={submitError}
        onClose={() => setSubmitError(null)}
      />
    </>
  );
}

