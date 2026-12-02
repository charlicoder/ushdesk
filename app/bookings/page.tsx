'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Search, LayoutGrid, List, RefreshCw, AlertCircle,
  ChevronDown, Calendar, Clock, MapPin, User, Scissors,
  CreditCard, CheckCircle2, XCircle, BookOpen,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, X, ExternalLink, Hash, Home,
  History, Info, UserCheck, Copy, Check, Plus, Banknote, Printer, Loader2,
  FileText, Receipt, Eye, ShieldCheck, Filter, TrendingUp,
  FileSpreadsheet, Download, Trash2, Edit3, BellOff, AlertTriangle,
} from 'lucide-react';

function getPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 3) return [1, 2, 3, 4, 'ellipsis', total];
  if (current >= total - 2) return [1, 'ellipsis', total - 3, total - 2, total - 1, total];
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', total];
}
import { useBookings } from '@/hooks/use-bookings';
import { DashboardShell } from '@/components/dashboard/shell';
import { PageHeader } from '@/components/dashboard/page-header';
import { cn } from '@/lib/utils';
import { authedFetch } from '@/lib/authedFetch';
import { useAppSelector } from '@/store/hooks';
import { checkBookingCancellationEligibility } from '@/lib/cancellation-policy';
import { RescheduleBookingModal } from '@/components/bookings/RescheduleBookingModal';
import { BookingReceiptModal } from '@/components/bookings/BookingReceiptModal';
import { InvoiceDetailModal } from '@/components/bookings/InvoiceDetailModal';
import { BookingCancellationModal } from '@/components/bookings/BookingCancellationModal';
import {
  DateRangeFilter,
  DateFilterActiveBadge,
  type DateFilterType,
  type DateRange,
  matchesDateRange,
} from '@/components/dashboard/date-range-filter';

import {
  Booking, normalise, formatDateTime, formatDate, formatTime, initials,
  STATUS_STYLES, PAYMENT_STYLES, STATUS_BAR, statusStyle, paymentStyle,
  CustomerAvatar, DRow, BookingDetailPopup,
} from "@/components/bookings/BookingDetailPopup";
import { BookingSalesReportModal, type BookingSalesPeriod } from '@/components/bookings/BookingSalesReportModal';
import { getAssignedBranchId, getAssignedBranchName } from '@/lib/branchScope';
import { formatReportDate } from '@/lib/reportDate';

type ExportReportFormat = 'xlsx' | 'csv';
type BookingFieldCategory = 'General' | 'Service' | 'Financial' | 'Parties' | 'Audit';

interface BookingExportField {
  id: string;
  label: string;
  category: BookingFieldCategory;
  defaultSelected: boolean;
  numeric?: boolean;
}

const BOOKING_EXPORT_FIELDS: BookingExportField[] = [
  { id: 'booking_number', label: 'Booking Number', category: 'General', defaultSelected: true },
  { id: 'appointment_date', label: 'Appointment Date', category: 'General', defaultSelected: true },
  { id: 'appointment_time', label: 'Appointment Time', category: 'General', defaultSelected: true },
  { id: 'branch_name', label: 'Branch', category: 'General', defaultSelected: true },
  { id: 'booking_type', label: 'Booking Type', category: 'General', defaultSelected: true },
  { id: 'status', label: 'Status', category: 'General', defaultSelected: true },
  { id: 'channel', label: 'Channel / Source', category: 'General', defaultSelected: true },
  { id: 'service_name', label: 'Service(s)', category: 'Service', defaultSelected: true },
  { id: 'therapist_name', label: 'Therapist', category: 'Service', defaultSelected: true },
  { id: 'arrangement_name', label: 'Room / Arrangement', category: 'Service', defaultSelected: false },
  { id: 'duration', label: 'Duration (min)', category: 'Service', defaultSelected: true, numeric: true },
  { id: 'payment_status', label: 'Payment Status', category: 'Financial', defaultSelected: true },
  { id: 'payment_gateway', label: 'Payment Gateway', category: 'Financial', defaultSelected: false },
  { id: 'payment_method', label: 'Payment Method', category: 'Financial', defaultSelected: false },
  { id: 'discount', label: 'Discount', category: 'Financial', defaultSelected: true, numeric: true },
  { id: 'total_amount', label: 'Total Amount', category: 'Financial', defaultSelected: true, numeric: true },
  { id: 'currency', label: 'Currency', category: 'Financial', defaultSelected: true },
  { id: 'payment_number', label: 'Payment Number', category: 'Financial', defaultSelected: false },
  { id: 'customer_name', label: 'Customer Name', category: 'Parties', defaultSelected: true },
  { id: 'customer_phone', label: 'Customer Phone', category: 'Parties', defaultSelected: true },
  { id: 'created_at', label: 'Created At', category: 'Audit', defaultSelected: false },
  { id: 'booking_id', label: 'Booking UUID', category: 'Audit', defaultSelected: false },
];

const BOOKING_FIELD_CATEGORIES: BookingFieldCategory[] = ['General', 'Service', 'Financial', 'Parties', 'Audit'];

const BATCH_STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'checked_in', label: 'Checked In' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'parked', label: 'Parked' },
  { value: 'no_show', label: 'No Show' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'requested', label: 'Requested' },
];

// ── Page ───────────────────────────────────────────────────────────────────────
export default function BookingListPage() {
  const [search,          setSearch]          = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [branchFilter,    setBranchFilter]    = useState('');
  const [statusFilter,    setStatusFilter]    = useState('');
  const [payFilter,       setPayFilter]       = useState('');
  const [channelFilter,   setChannelFilter]   = useState('');
  const [showFilters,     setShowFilters]     = useState(false);
  const [viewMode,        setViewMode]        = useState<'grid' | 'list'>('list');
  const [page,            setPage]            = useState(1);
  const [pageSize,        setPageSize]        = useState(20);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  // Date filters
  const [dateFilter, setDateFilter] = useState<DateFilterType>('all');
  const [dateRange,  setDateRange]  = useState<DateRange>({});
  const [salesMenuOpen, setSalesMenuOpen] = useState(false);
  const [salesPeriod, setSalesPeriod] = useState<BookingSalesPeriod | null>(null);

  // Multiselect, Export & Silent Batch Actions state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportReportFormat>('xlsx');
  const [exportScope, setExportScope] = useState<'all' | 'selected'>('all');
  const [selectedFieldIds, setSelectedFieldIds] = useState<Set<string>>(
    () => new Set(BOOKING_EXPORT_FIELDS.filter((f) => f.defaultSelected).map((f) => f.id)),
  );
  const [batchStatusModalOpen, setBatchStatusModalOpen] = useState(false);
  const [batchTargetStatus, setBatchTargetStatus] = useState('completed');
  const [batchStatusReason, setBatchStatusReason] = useState('');
  const [batchDeleteModalOpen, setBatchDeleteModalOpen] = useState(false);
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchFeedback, setBatchFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const { user } = useAppSelector((state) => state.auth);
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

  const [apiBranches, setApiBranches] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    authedFetch('/api/v1/branches?page_size=200')
      .then((r) => r.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.data ?? data?.results ?? []);
        if (Array.isArray(list)) {
          const items = list
            .map((b: any) => ({
              id: String(b.id || b.branch_id || '').trim(),
              name: String(b.name || b.branch_name || '').trim(),
            }))
            .filter((b) => b.name);
          setApiBranches(items);
        }
      })
      .catch(() => {});
  }, []);

  const branchMap = useMemo(() => {
    const map = new Map<string, string>();
    apiBranches.forEach((b) => {
      if (b.id) map.set(b.id.toLowerCase(), b.name);
    });
    return map;
  }, [apiBranches]);

  const restrictedBranchId = assignedBranch.id || (user?.branch_id ? String(user.branch_id).trim() : null);
  const restrictedBranchName =
    assignedBranch.name ||
    (user?.branch_name ? String(user.branch_name).trim() : null) ||
    (restrictedBranchId ? branchMap.get(restrictedBranchId.toLowerCase()) ?? null : null);

  // Debounce search so server-side query doesn't fire on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const proxyUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('page_size', String(pageSize));
    if (debouncedSearch) {
      params.set('search', debouncedSearch.replace(/^#/, ''));
    }
    if (statusFilter) {
      params.set('status', statusFilter);
    }
    if (payFilter) {
      params.set('payment_status', payFilter);
    }
    if (dateRange.from) {
      params.set('from_date', dateRange.from);
      params.set('date_from', dateRange.from);
    }
    if (dateRange.to) {
      params.set('to_date', dateRange.to);
      params.set('date_to', dateRange.to);
    }
    return `/api/v1/bookings?${params.toString()}`;
  }, [page, pageSize, debouncedSearch, statusFilter, payFilter, dateRange]);

  const { data: rawBookings, loading, error, pagination, refetch } = useBookings<Record<string, unknown>>(proxyUrl, []);

  useEffect(() => { setPage(1); }, [debouncedSearch, branchFilter, statusFilter, payFilter, channelFilter, dateFilter, dateRange]);

  const bookings    = useMemo(() => rawBookings.map(normalise), [rawBookings]);
  const branches    = useMemo(() => Array.from(new Set(bookings.map((b) => b.branch_name))).filter(Boolean).sort(),    [bookings]);
  const statuses    = useMemo(() => Array.from(new Set(bookings.map((b) => b.status))).filter(Boolean).sort(),         [bookings]);
  const payStatuses = useMemo(() => Array.from(new Set(bookings.map((b) => b.payment_status))).filter(Boolean).sort(), [bookings]);
  const channels    = useMemo(() => Array.from(new Set(bookings.map((b) => (b.channel || b.source || b.payment_through || '').trim()))).filter(Boolean).sort(), [bookings]);

  const filtered = useMemo(() => {
    // If debouncedSearch has already synced with search, the server already filtered by booking_number / customer / service / therapist
    const q = debouncedSearch === search.trim() ? '' : search.trim().toLowerCase();
    const cleanQ = q.replace(/^#/, '');
    const cleanPhoneQ = q.replace(/[\s\-+()]/g, '');

    return bookings.filter((b) => {
      const bPhoneClean = b.customer_phone ? b.customer_phone.replace(/[\s\-+()]/g, '').toLowerCase() : '';
      const bNumClean = b.booking_number ? b.booking_number.toLowerCase().replace(/^#/, '') : '';

      const matchSearch =
        !q ||
        (b.booking_number ? b.booking_number.toLowerCase().includes(q) || (cleanQ ? bNumClean.includes(cleanQ) : false) : false) ||
        b.id.toLowerCase().includes(cleanQ) ||
        b.customer_name.toLowerCase().includes(q) ||
        (b.customer_phone ? b.customer_phone.toLowerCase().includes(q) || (cleanPhoneQ ? bPhoneClean.includes(cleanPhoneQ) : false) : false) ||
        (b.service_name ? b.service_name.toLowerCase().includes(q) : false) ||
        (b.therapist_name ? b.therapist_name.toLowerCase().includes(q) : false) ||
        (b.branch_name ? b.branch_name.toLowerCase().includes(q) : false) ||
        (b.channel ? b.channel.toLowerCase().includes(q) : false);

      const matchBranch  = !branchFilter  || b.branch_name.toLowerCase() === branchFilter.toLowerCase();
      const matchStatus  = !statusFilter  || b.status.toLowerCase()      === statusFilter.toLowerCase();
      const matchPay     = !payFilter     || b.payment_status.toLowerCase() === payFilter.toLowerCase();
      const matchChannel = !channelFilter || (b.channel || b.source || b.payment_through || '').trim().toLowerCase() === channelFilter.trim().toLowerCase();
      const matchDate    = matchesDateRange(b.appointment_start || b.created_at, dateRange);
      return matchSearch && matchBranch && matchStatus && matchPay && matchChannel && matchDate;
    });
  }, [bookings, search, debouncedSearch, branchFilter, statusFilter, payFilter, channelFilter, dateRange]);

  const hasDateFilter = dateFilter !== 'all';
  const activeCount   = [branchFilter, statusFilter, payFilter, channelFilter].filter(Boolean).length;
  const hasFilter     = Boolean(search || activeCount > 0 || hasDateFilter);
  const clearAll      = () => {
    setSearch('');
    setDebouncedSearch('');
    setBranchFilter('');
    setStatusFilter('');
    setPayFilter('');
    setChannelFilter('');
    setDateFilter('all');
    setDateRange({});
  };
  const hasNextPage  = pagination ? page < pagination.total_pages : false;
  const hasPrevPage  = page > 1;
  const totalCount   = pagination?.count ?? rawBookings.length;
  const totalPages   = pagination?.total_pages ?? Math.max(1, Math.ceil(totalCount / pageSize));
  const pageNumbers  = useMemo(() => getPageNumbers(page, totalPages), [page, totalPages]);

  // ── Multiselect Helpers ──
  const selectedBookings = useMemo(
    () => filtered.filter((b) => selectedIds.has(b.id)),
    [filtered, selectedIds],
  );
  const pageIds = useMemo(() => filtered.map((b) => b.id), [filtered]);
  const isAllPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const isSomePageSelected = pageIds.some((id) => selectedIds.has(id)) && !isAllPageSelected;

  const toggleRowSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePageSelection = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const selectAllOnPage = () => {
    setSelectedIds(new Set(pageIds));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  // Escape closes batch/export modals
  useEffect(() => {
    if (!exportModalOpen && !batchStatusModalOpen && !batchDeleteModalOpen) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !batchSubmitting) {
        if (exportModalOpen) setExportModalOpen(false);
        else if (batchStatusModalOpen) setBatchStatusModalOpen(false);
        else if (batchDeleteModalOpen) setBatchDeleteModalOpen(false);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [exportModalOpen, batchStatusModalOpen, batchDeleteModalOpen, batchSubmitting]);

  const openExportModal = (scope?: 'all' | 'selected') => {
    setExportScope(scope ?? (selectedBookings.length > 0 ? 'selected' : 'all'));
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

  const handleToggleFieldCategory = (category: BookingFieldCategory) => {
    const catFieldIds = BOOKING_EXPORT_FIELDS.filter((f) => f.category === category).map((f) => f.id);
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

  const getEffectiveTotalAmount = (b: Booking): number => {
    const raw = (b.raw ?? {}) as Record<string, any>;
    const rawTotal = parseFloat(String(b.total_amount || 0)) || 0;
    const sessions = Array.isArray(b.sessions) ? b.sessions : [];
    const firstSessSvc = Array.isArray((sessions[0] as any)?.services) ? (sessions[0] as any).services[0] : null;
    const svcs = Array.isArray(b.services) ? b.services : [];
    const sd = (raw.service_data ?? {}) as Record<string, any>;
    const vd = (raw.voucher_data ?? {}) as Record<string, any>;

    const isPkg = Boolean(
      firstSessSvc?.package_id ||
      firstSessSvc?.package_name ||
      firstSessSvc?.package_price ||
      (svcs[0] as any)?.package_id ||
      (svcs[0] as any)?.package_name ||
      (svcs[0] as any)?.package_price ||
      sd.is_packaged_services ||
      sd.package_id ||
      vd.is_package ||
      vd.package_id ||
      String(b.service_name || '').toLowerCase().includes('package'),
    );
    if (!isPkg) return rawTotal;

    const pkgPrice = parseFloat(String(
      firstSessSvc?.package_price ??
      (svcs[0] as any)?.package_price ??
      vd.package_price ??
      sd.package_price ??
      raw.package_price ??
      raw.base_price ??
      raw.arrangement_price ??
      0,
    )) || 0;
    const addonPrice = parseFloat(String(raw.addon_price ?? b.addon_price ?? 0)) || 0;
    const extraPrice = parseFloat(String(raw.price_for_extra_minutes ?? raw.extra_minutes_price ?? 0)) || 0;
    const discount = parseFloat(String(raw.discount ?? b.discount ?? 0)) || 0;

    if (
      pkgPrice > 0 &&
      addonPrice > 0 &&
      extraPrice === 0 &&
      rawTotal >= pkgPrice + addonPrice - discount - 0.01
    ) {
      return Math.max(0, pkgPrice - discount);
    }
    return rawTotal;
  };

  const getBookingFieldValue = (b: Booking, fieldId: string): string => {
    const raw = (b.raw ?? {}) as Record<string, any>;
    switch (fieldId) {
      case 'booking_number': return b.booking_number || b.id.slice(0, 8);
      case 'appointment_date': return formatReportDate(b.appointment_start);
      case 'appointment_time': return `${formatTime(b.appointment_start)} - ${formatTime(b.appointment_end)}`;
      case 'branch_name': return b.branch_name || '—';
      case 'booking_type': return b.booking_type || '—';
      case 'status': return b.status || '—';
      case 'channel': return b.channel || b.source || b.payment_through || '—';
      case 'service_name': return b.service_name || '—';
      case 'therapist_name': return b.therapist_name || '—';
      case 'arrangement_name': return b.arrangement_name || '—';
      case 'duration': return String(b.total_duration || b.duration_minutes || 0);
      case 'payment_status': return (b.payment_status || 'unpaid').replace(/_/g, ' ');
      case 'payment_gateway': return b.payment_gateway || b.payment_provider || '—';
      case 'payment_method': return b.payment_method || '—';
      case 'discount': return (parseFloat(String(b.discount || raw.discount || 0)) || 0).toFixed(3);
      case 'total_amount': return getEffectiveTotalAmount(b).toFixed(3);
      case 'currency': return b.currency || 'KWD';
      case 'payment_number': return b.payment_number || String(raw.payment_number || '—');
      case 'customer_name': return b.customer_name || '—';
      case 'customer_phone': return b.customer_phone || '—';
      case 'created_at': return formatReportDate(b.created_at);
      case 'booking_id': return b.id;
      default: return '—';
    }
  };

  const handleGenerateExport = () => {
    const activeFields = BOOKING_EXPORT_FIELDS.filter((f) => selectedFieldIds.has(f.id));
    if (activeFields.length === 0) return;

    const targetRows =
      exportScope === 'selected' && selectedBookings.length > 0
        ? selectedBookings
        : filtered;
    if (targetRows.length === 0) return;

    const nowStr = new Date().toISOString().slice(0, 10);

    if (exportFormat === 'csv') {
      const esc = (v: unknown) => {
        const s = String(v ?? '');
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [
        activeFields.map((f) => esc(f.label)).join(','),
        ...targetRows.map((b) => activeFields.map((f) => esc(getBookingFieldValue(b, f.id))).join(',')),
      ];
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `ushspa_bookings_export_${nowStr}.csv`);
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
        .map((b) => {
          const cells = activeFields
            .map((f) => {
              const val = getBookingFieldValue(b, f.id);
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
 <Worksheet ss:Name="Bookings">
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
      link.setAttribute('download', `ushspa_bookings_export_${nowStr}.xls`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }

    setExportModalOpen(false);
  };

  // ── Silent Batch Status Update (no SMS/messages sent to customers) ──
  const handleConfirmBatchStatus = async () => {
    const ids = selectedBookings.map((b) => b.id);
    if (ids.length === 0) return;
    setBatchSubmitting(true);
    setBatchFeedback(null);
    try {
      const res = await authedFetch('/booknpay/api/v1/bookings/batch-status/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          booking_ids: ids,
          status: batchTargetStatus,
          reason: batchStatusReason.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.detail?.message ?? json?.detail ?? json?.message ?? `Failed (${res.status})`);
      }
      const updatedCount = Number(json?.updated_count ?? ids.length);
      setBatchStatusModalOpen(false);
      setBatchStatusReason('');
      clearSelection();
      setBatchFeedback({
        type: 'success',
        message: `Updated ${updatedCount} booking${updatedCount !== 1 ? 's' : ''} to "${batchTargetStatus.replace(/_/g, ' ')}" silently (no customer messages sent).`,
      });
      refetch();
    } catch (e) {
      setBatchFeedback({
        type: 'error',
        message: e instanceof Error ? e.message : 'Failed to batch update booking statuses',
      });
    } finally {
      setBatchSubmitting(false);
    }
  };

  // ── Silent Batch Delete (no SMS/messages sent to customers) ──
  const handleConfirmBatchDelete = async () => {
    const ids = selectedBookings.map((b) => b.id);
    if (ids.length === 0) return;
    setBatchSubmitting(true);
    setBatchFeedback(null);
    try {
      const res = await authedFetch('/booknpay/api/v1/bookings/batch-delete/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ booking_ids: ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.detail?.message ?? json?.detail ?? json?.message ?? `Failed (${res.status})`);
      }
      const deletedCount = Number(json?.deleted_count ?? ids.length);
      setBatchDeleteModalOpen(false);
      clearSelection();
      setBatchFeedback({
        type: 'success',
        message: `Deleted ${deletedCount} booking${deletedCount !== 1 ? 's' : ''} silently (no customer messages sent).`,
      });
      refetch();
    } catch (e) {
      setBatchFeedback({
        type: 'error',
        message: e instanceof Error ? e.message : 'Failed to batch delete bookings',
      });
    } finally {
      setBatchSubmitting(false);
    }
  };

  return (
    <DashboardShell>
      <PageHeader title="Booking List" subtitle={loading ? 'Loading…' : `${filtered.length} bookings on this page`} />

      {error && !loading && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={refetch} className="flex items-center gap-1 font-semibold hover:underline"><RefreshCw className="h-3.5 w-3.5" /> Retry</button>
        </div>
      )}

      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px] sm:min-w-[320px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by booking #, name, phone number…"
            className="h-10 w-full rounded-xl border border-border/60 bg-card pl-9 pr-9 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Date Range Filter */}
        <DateRangeFilter
          buttonLabelPrefix="Date Filters"
          dateFilter={dateFilter}
          dateRange={dateRange}
          onChange={(type, range) => {
            setDateFilter(type);
            setDateRange(range);
            setPage(1);
          }}
        />

        {/* Filter toggle */}
        <button
          onClick={() => setShowFilters((v) => !v)}
          className={cn(
            'flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition cursor-pointer',
            showFilters || activeCount > 0
              ? 'border-primary/40 bg-primary/10 text-primary'
              : 'border-border/60 bg-card hover:bg-muted/60',
          )}
        >
          <Filter className="h-4 w-4" />
          Filters
          {activeCount > 0 && (
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground font-bold">
              {activeCount}
            </span>
          )}
        </button>

        {/* View toggle */}
        <div className="flex items-center rounded-xl border border-border/60 bg-card p-1">
          {(['list', 'grid'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer',
                viewMode === m ? 'bg-primary text-primary-foreground shadow' : 'text-muted-foreground hover:text-foreground',
              )}
              aria-label={m === 'grid' ? 'Grid view' : 'List view'}
            >
              {m === 'grid' ? <LayoutGrid className="h-4 w-4" /> : <List className="h-4 w-4" />}
            </button>
          ))}
        </div>

        {/* Refresh */}
        <button
          onClick={() => refetch()}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/60 bg-card hover:bg-muted/60 transition cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
        </button>

        {/* Export button */}
        <button
          type="button"
          onClick={() => openExportModal()}
          disabled={filtered.length === 0}
          className="flex h-10 items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 text-sm font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 transition cursor-pointer"
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>{selectedBookings.length > 0 ? `Export (${selectedBookings.length})` : 'Export'}</span>
        </button>

        {/* Sales Reports dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setSalesMenuOpen((o) => !o)}
            className="flex h-10 items-center gap-2 rounded-xl border border-border/60 bg-card px-4 text-sm font-bold text-foreground hover:bg-muted/60 transition cursor-pointer"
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

        {/* Clear */}
        {hasFilter && (
          <button
            onClick={clearAll}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-border/60 bg-card px-4 text-sm text-muted-foreground hover:text-destructive transition cursor-pointer"
          >
            <X className="h-4 w-4" /> Clear
          </button>
        )}

        <div className="ml-auto hidden sm:flex items-center">
          <span className="text-xs text-muted-foreground">{filtered.length} shown</span>
        </div>
      </div>

      {/* ── Filter Panel ── */}
      {showFilters && (
        <div className="mt-3 mb-5 rounded-2xl border border-border/50 bg-card/80 backdrop-blur p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Branch */}
          <div>
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Branch</label>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="h-9 w-full rounded-xl border border-border/60 bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
            >
              <option value="">All Branches</option>
              {branches.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>

          {/* Status */}
          <div>
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-full rounded-xl border border-border/60 bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
            >
              <option value="">All Statuses</option>
              {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {/* Payment Status */}
          <div>
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Payment Status</label>
            <select
              value={payFilter}
              onChange={(e) => setPayFilter(e.target.value)}
              className="h-9 w-full rounded-xl border border-border/60 bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
            >
              <option value="">All Payment Statuses</option>
              {payStatuses.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          {/* Channel / Source */}
          <div>
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Channel / Source</label>
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="h-9 w-full rounded-xl border border-border/60 bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
            >
              <option value="">All Channels / Sources</option>
              {channels.map((c) => (
                <option key={c} value={c}>
                  {c.toLowerCase() === 'ushdesk' ? 'USHDesk' : c.charAt(0).toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Active Date Filter Badge */}
      <DateFilterActiveBadge
        dateFilter={dateFilter}
        dateRange={dateRange}
        onClear={() => {
          setDateFilter('all');
          setDateRange({});
          setPage(1);
        }}
      />

      {/* Batch Feedback Banner */}
      {batchFeedback && (
        <div
          className={cn(
            'mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-semibold',
            batchFeedback.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-destructive/30 bg-destructive/10 text-destructive',
          )}
        >
          <span>{batchFeedback.message}</span>
          <button
            type="button"
            onClick={() => setBatchFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Selection Action Bar */}
      {selectedBookings.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-bold text-foreground">
              {selectedBookings.length.toLocaleString()} selected
            </span>
            {selectedBookings.length < filtered.length && (
              <button
                type="button"
                onClick={selectAllOnPage}
                className="font-semibold text-primary hover:underline cursor-pointer"
              >
                Select all {filtered.length} on page
              </button>
            )}
            <button
              type="button"
              onClick={clearSelection}
              className="font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Clear selection
            </button>
            <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
              <BellOff className="h-3 w-3" />
              Silent batch actions (no customer SMS)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openExportModal('selected')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export ({selectedBookings.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBatchFeedback(null);
                setBatchStatusModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:opacity-95 px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-xs transition cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Update Status</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBatchFeedback(null);
                setBatchDeleteModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-destructive hover:opacity-95 px-3 py-1.5 text-xs font-bold text-destructive-foreground shadow-xs transition cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      {/* Skeleton */}
      {loading && (
        <div className={cn(viewMode === 'grid' ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-2')}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={cn('rounded-2xl shimmer', viewMode === 'grid' ? 'h-52' : 'h-16')} />
          ))}
        </div>
      )}

      {/* Empty */}
      {!loading && filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <BookOpen className="h-12 w-12 mb-3 opacity-20" />
          <p className="text-sm font-medium">No bookings found</p>
          <p className="text-xs mt-1 opacity-70">Try adjusting your filters or load a different page</p>
        </div>
      )}

      {/* ── GRID VIEW ── */}
      {!loading && filtered.length > 0 && viewMode === 'grid' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((b) => {
            const isSelected = selectedIds.has(b.id);
            return (
            <div key={b.id} onClick={() => setSelectedBooking(b)}
              className={cn(
                'group rounded-2xl border border-border/50 bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md cursor-pointer animate-fade-in-up',
                isSelected && 'border-primary/60 bg-primary/5 ring-1 ring-primary/30',
              )}>
              <div className="flex items-center gap-3 mb-3">
                <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                  <input
                    type="checkbox"
                    aria-label={`Select booking ${b.booking_number || b.id}`}
                    checked={isSelected}
                    onChange={() => toggleRowSelection(b.id)}
                    className="h-4 w-4 rounded border-border accent-primary cursor-pointer align-middle"
                  />
                </div>
                <CustomerAvatar name={b.customer_name} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-sm truncate">{b.customer_name}</p>
                  {b.booking_number && <p className="text-[11px] font-mono font-bold text-primary">{b.booking_number}</p>}
                  {b.customer_phone && <p className="text-xs text-muted-foreground">{b.customer_phone}</p>}
                </div>
                <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize shrink-0', statusStyle(b.status))}>{b.status}</span>
              </div>
              <div className="mb-2 rounded-xl bg-muted/40 px-3 py-2">
                <p className="text-xs font-semibold text-foreground truncate">{b.service_name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {b.service_category ? `${b.service_category} · ` : ''}{b.total_duration || b.duration_minutes} min
                  {(b.addons_duration > 0 || b.extra_minutes > 0) && (
                    <span className="ml-1 text-[10px] text-primary font-medium">
                      ({b.duration_minutes}m{b.addons_duration > 0 ? `+${b.addons_duration}m` : ''}{b.extra_minutes > 0 ? `+${b.extra_minutes}m` : ''})
                    </span>
                  )}
                </p>
              </div>
              <div className="space-y-1 text-xs text-muted-foreground">
                <p className="flex items-center gap-1.5"><Calendar className="h-3 w-3 shrink-0" />{formatDate(b.appointment_start)}<span className="ml-1">{formatTime(b.appointment_start)} – {formatTime(b.appointment_end)}</span></p>
                <p className="flex items-center gap-1.5"><MapPin className="h-3 w-3 shrink-0" /> {b.branch_name}</p>
                <p className="flex items-center gap-1.5"><User className="h-3 w-3 shrink-0" /> {b.therapist_name}</p>
                {b.arrangement_name && <p className="flex items-center gap-1.5"><Scissors className="h-3 w-3 shrink-0" /> {b.arrangement_name}</p>}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-border/40 pt-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <CreditCard className="h-3 w-3 text-muted-foreground" />
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize', paymentStyle(b.payment_status))}>{(b.payment_status || 'unpaid').replace(/_/g, ' ')}</span>
                  {b.payment_gateway && <span className="text-[11px] text-muted-foreground">via {b.payment_gateway}</span>}
                  {b.channel && (
                    <span className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                      b.channel.toLowerCase() === 'ushdesk'
                        ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20'
                        : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                    )}>
                      {b.channel}
                    </span>
                  )}
                </div>
                <p className="font-bold text-sm text-primary">{getEffectiveTotalAmount(b).toFixed(3)} <span className="text-[11px] font-normal text-muted-foreground">{b.currency}</span></p>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* ── LIST VIEW ── */}
      {!loading && filtered.length > 0 && viewMode === 'list' && (
        <>
          {/* Mobile view: Beautiful responsive cards */}
          <div className="block sm:hidden space-y-3">
            {filtered.map((b) => {
              const isSelected = selectedIds.has(b.id);
              return (
              <div
                key={b.id}
                onClick={() => setSelectedBooking(b)}
                className={cn(
                  'group rounded-2xl border border-border/60 bg-card p-4 shadow-xs transition-all active:scale-[0.99] hover:border-primary/40 hover:shadow-md cursor-pointer',
                  isSelected && 'border-primary/60 bg-primary/5 ring-1 ring-primary/30',
                )}
              >
                {/* Header: Avatar, Name, Booking #, Status */}
                <div className="flex items-start justify-between gap-2.5 mb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                      <input
                        type="checkbox"
                        aria-label={`Select booking ${b.booking_number || b.id}`}
                        checked={isSelected}
                        onChange={() => toggleRowSelection(b.id)}
                        className="h-4 w-4 rounded border-border accent-primary cursor-pointer align-middle"
                      />
                    </div>
                    <CustomerAvatar name={b.customer_name} size="sm" />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-foreground truncate">{b.customer_name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {b.booking_number && (
                          <span className="font-mono text-[10px] font-extrabold text-primary bg-primary/10 px-1.5 py-0.5 rounded">
                            {b.booking_number}
                          </span>
                        )}
                        {b.customer_phone && (
                          <span className="text-[11px] text-muted-foreground truncate">{b.customer_phone}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold capitalize shrink-0', statusStyle(b.status))}>
                    {b.status === 'confirmed' || b.status === 'completed' ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <XCircle className="h-3 w-3" />
                    )}
                    {b.status}
                  </span>
                </div>

                {/* Service & Duration */}
                <div className="mb-2.5 rounded-xl bg-muted/40 p-2.5">
                  <p className="text-xs font-semibold text-foreground truncate">{b.service_name}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {b.service_category ? `${b.service_category} · ` : ''}{b.total_duration || b.duration_minutes} min
                    {(b.addons_duration > 0 || b.extra_minutes > 0) && (
                      <span className="ml-1 text-[10px] text-primary font-medium">
                        ({b.duration_minutes}m{b.addons_duration > 0 ? `+${b.addons_duration}m` : ''}{b.extra_minutes > 0 ? `+${b.extra_minutes}m` : ''})
                      </span>
                    )}
                  </p>
                </div>

                {/* Schedule Info */}
                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground mb-3">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Calendar className="h-3 w-3 shrink-0 text-primary/70" />
                    <span className="truncate">{formatDate(b.appointment_start)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Clock className="h-3 w-3 shrink-0 text-primary/70" />
                    <span className="truncate">{formatTime(b.appointment_start)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MapPin className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                    <span className="truncate">{b.branch_name || '—'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <User className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                    <span className="truncate">{b.therapist_name || '—'}</span>
                  </div>
                </div>

                {/* Footer: Payment, Channel, Amount */}
                <div className="flex items-center justify-between border-t border-border/40 pt-2.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold capitalize', paymentStyle(b.payment_status))}>
                      {(b.payment_status || 'unpaid').replace(/_/g, ' ')}
                    </span>
                    {b.channel && (
                      <span className={cn(
                        'rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider',
                        b.channel.toLowerCase() === 'ushdesk'
                          ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20'
                          : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                      )}>
                        {b.channel}
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-sm text-primary">
                      {getEffectiveTotalAmount(b).toFixed(3)}{' '}
                      <span className="text-[10px] font-normal text-muted-foreground">{b.currency}</span>
                    </p>
                  </div>
                </div>
              </div>
              );
            })}
          </div>

          {/* Desktop/Tablet view: Table with clean horizontal scrolling on smaller screens */}
          <div className="hidden sm:block overflow-x-auto rounded-2xl border border-border/60 bg-card shadow-sm scrollbar-thin">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-border/50 bg-muted/40">
                  <th className="w-10 pl-4 pr-2 py-3 text-center">
                    <input
                      type="checkbox"
                      aria-label="Select all bookings on this page"
                      checked={isAllPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomePageSelected;
                      }}
                      onChange={togglePageSelection}
                      className="h-4 w-4 rounded border-border accent-primary cursor-pointer align-middle"
                    />
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Customer</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Service</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Branch / Therapist</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Date &amp; Time</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-muted-foreground">Type</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-muted-foreground">Status</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-muted-foreground">Payment</th>
                  <th className="pl-4 pr-6 sm:pr-8 py-3 text-right text-xs font-semibold text-muted-foreground whitespace-nowrap">Amount</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b, i) => {
                  const isSelected = selectedIds.has(b.id);
                  return (
                  <tr key={b.id} onClick={() => setSelectedBooking(b)}
                    className={cn(
                      'border-b border-border/30 transition hover:bg-primary/5 cursor-pointer',
                      i % 2 !== 0 && !isSelected && 'bg-muted/10',
                      isSelected && 'bg-primary/10',
                    )}>
                    <td className="w-10 pl-4 pr-2 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select booking ${b.booking_number || b.id}`}
                        checked={isSelected}
                        onChange={() => toggleRowSelection(b.id)}
                        className="h-4 w-4 rounded border-border accent-primary cursor-pointer align-middle"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <CustomerAvatar name={b.customer_name} size="sm" />
                        <div>
                          <p className="font-semibold text-sm leading-tight">{b.customer_name}</p>
                          {b.booking_number && <p className="text-[11px] font-mono font-bold text-primary">{b.booking_number}</p>}
                          {b.customer_phone && <p className="text-[11px] text-muted-foreground">{b.customer_phone}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-foreground max-w-[160px] truncate">{b.service_name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {b.service_category ? `${b.service_category} · ` : ''}{b.total_duration || b.duration_minutes} min
                        {(b.addons_duration > 0 || b.extra_minutes > 0) && (
                          <span className="ml-1 text-[10px] text-primary font-medium">
                            ({b.duration_minutes}m{b.addons_duration > 0 ? `+${b.addons_duration}m` : ''}{b.extra_minutes > 0 ? `+${b.extra_minutes}m` : ''})
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs text-muted-foreground space-y-1">
                        <p className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="max-w-[160px] truncate">{b.branch_name || '—'}</span>
                        </p>
                        <p className="flex items-center gap-1">
                          <User className="h-3 w-3 shrink-0" />
                          <span className="max-w-[160px] truncate">{b.therapist_name || '—'}</span>
                        </p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs text-muted-foreground space-y-0.5 whitespace-nowrap">
                        <p className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {formatDate(b.appointment_start)}</p>
                        <p className="flex items-center gap-1"><Clock className="h-3 w-3" /> {formatTime(b.appointment_start)}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span className="inline-block rounded-full bg-muted/60 px-2.5 py-0.5 text-[11px] font-semibold capitalize">{b.booking_type}</span>
                        {b.channel && (
                          <span className={cn(
                            'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                            b.channel.toLowerCase() === 'ushdesk'
                              ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20'
                              : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                          )}>
                            {b.channel}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize', statusStyle(b.status))}>
                        {b.status === 'confirmed' || b.status === 'completed' ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                        {b.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize', paymentStyle(b.payment_status))}>
                        {b.payment_status ? b.payment_status.replace(/_/g, ' ') : '—'}
                      </span>
                    </td>
                    <td className="pl-4 pr-6 sm:pr-8 py-3 text-right">
                      <p className="font-bold text-sm text-primary whitespace-nowrap">{getEffectiveTotalAmount(b).toFixed(3)}</p>
                      <p className="text-[11px] text-muted-foreground">{b.currency}</p>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ── Pagination ── */}
      {!loading && totalPages > 1 && (
        <div className="mt-6 flex flex-col md:flex-row items-center justify-between gap-4 rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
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
              of <strong className="text-foreground font-semibold">{totalCount.toLocaleString()}</strong> bookings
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
              disabled={!hasPrevPage}
              title="Previous page"
              aria-label="Previous page"
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer',
                !hasPrevPage
                  ? 'border-border/40 text-muted-foreground/30 cursor-not-allowed'
                  : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground active:scale-95'
              )}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1">
              {pageNumbers.map((p, idx) => {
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
              disabled={!hasNextPage}
              title="Next page"
              aria-label="Next page"
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer',
                !hasNextPage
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
      )}

      {/* ── Export Bookings Modal (XLSX / CSV + Column Picker) ── */}
      {exportModalOpen && (() => {
        const targetCount =
          exportScope === 'selected' && selectedBookings.length > 0
            ? selectedBookings.length
            : filtered.length;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
            onClick={() => setExportModalOpen(false)}
          >
            <div
              className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl border border-border bg-card shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-border/50 px-6 py-4 bg-muted/20 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">Export Bookings</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Export {targetCount.toLocaleString()} booking{targetCount !== 1 ? 's' : ''} with custom columns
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

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {selectedBookings.length > 0 && selectedBookings.length < filtered.length && (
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
                        <span className="font-mono font-bold text-foreground">{selectedBookings.length}</span>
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
                        <span>All Shown Bookings</span>
                        <span className="font-mono font-bold text-foreground">{filtered.length}</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                    1. Choose File Format
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                        {exportFormat === 'xlsx' && <span className="h-2 w-2 rounded-full bg-emerald-500" />}
                      </div>
                      <span className="font-bold text-xs text-foreground">Excel Workbook</span>
                      <span className="text-[10px] text-muted-foreground mt-0.5">Formatted spreadsheet (.xlsx / .xls)</span>
                    </button>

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
                        {exportFormat === 'csv' && <span className="h-2 w-2 rounded-full bg-blue-500" />}
                      </div>
                      <span className="font-bold text-xs text-foreground">CSV Table</span>
                      <span className="text-[10px] text-muted-foreground mt-0.5">UTF-8 comma-separated (.csv)</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        2. Select Columns
                      </label>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        <strong className="text-foreground">{selectedFieldIds.size}</strong> of {BOOKING_EXPORT_FIELDS.length} columns selected
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedFieldIds(new Set(BOOKING_EXPORT_FIELDS.map((f) => f.id)))}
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

                  <div className="flex flex-wrap gap-1.5">
                    {BOOKING_FIELD_CATEGORIES.map((cat) => {
                      const catFields = BOOKING_EXPORT_FIELDS.filter((f) => f.category === cat);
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[280px] overflow-y-auto p-2 border border-border/50 rounded-2xl bg-muted/10">
                    {BOOKING_EXPORT_FIELDS.map((field) => {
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
                    onClick={handleGenerateExport}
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

      {/* ── Silent Batch Status Update Modal ── */}
      {batchStatusModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => !batchSubmitting && setBatchStatusModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-border bg-card shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border/50 px-5 py-4 bg-muted/20">
              <div className="flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary">
                  <Edit3 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Batch Update Status</h3>
                  <p className="text-xs text-muted-foreground">
                    {selectedBookings.length} booking{selectedBookings.length !== 1 ? 's' : ''} selected
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={batchSubmitting}
                onClick={() => setBatchStatusModalOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-sky-700 dark:text-sky-300">
                <BellOff className="h-4 w-4 shrink-0 mt-0.5" />
                <p>
                  <strong>Silent update:</strong> No SMS, WhatsApp, or email notifications will be sent to customers.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-foreground uppercase tracking-wider text-[11px] block">
                  New Status
                </label>
                <select
                  value={batchTargetStatus}
                  onChange={(e) => setBatchTargetStatus(e.target.value)}
                  disabled={batchSubmitting}
                  className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary"
                >
                  {BATCH_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-foreground uppercase tracking-wider text-[11px] block">
                  Note / Reason (Optional)
                </label>
                <input
                  value={batchStatusReason}
                  onChange={(e) => setBatchStatusReason(e.target.value)}
                  disabled={batchSubmitting}
                  placeholder="e.g. End-of-day status cleanup"
                  className="h-10 w-full rounded-xl border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border/50 bg-muted/20 px-5 py-3.5">
              <button
                type="button"
                disabled={batchSubmitting}
                onClick={() => setBatchStatusModalOpen(false)}
                className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={batchSubmitting || selectedBookings.length === 0}
                onClick={() => void handleConfirmBatchStatus()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2 text-xs font-bold text-primary-foreground shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {batchSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Update {selectedBookings.length} Booking{selectedBookings.length !== 1 ? 's' : ''}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Silent Batch Delete Confirmation Modal ── */}
      {batchDeleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => !batchSubmitting && setBatchDeleteModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-border bg-card shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border/50 px-5 py-4 bg-destructive/5">
              <div className="flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-destructive/15 text-destructive">
                  <Trash2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Delete Selected Bookings</h3>
                  <p className="text-xs text-muted-foreground">
                    {selectedBookings.length} booking{selectedBookings.length !== 1 ? 's' : ''} will be permanently removed
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={batchSubmitting}
                onClick={() => setBatchDeleteModalOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <p>
                  This action permanently deletes the selected booking records and cannot be undone.
                </p>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-sky-700 dark:text-sky-300">
                <BellOff className="h-4 w-4 shrink-0 mt-0.5" />
                <p>
                  <strong>Silent delete:</strong> No SMS, WhatsApp, or email notifications will be sent to customers.
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3 max-h-32 overflow-y-auto space-y-1">
                {selectedBookings.slice(0, 10).map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-bold text-primary">{b.booking_number || b.id.slice(0, 8)}</span>
                    <span className="truncate text-muted-foreground">{b.customer_name}</span>
                  </div>
                ))}
                {selectedBookings.length > 10 && (
                  <p className="text-[11px] text-muted-foreground pt-1">
                    +{selectedBookings.length - 10} more booking{selectedBookings.length - 10 !== 1 ? 's' : ''}…
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border/50 bg-muted/20 px-5 py-3.5">
              <button
                type="button"
                disabled={batchSubmitting}
                onClick={() => setBatchDeleteModalOpen(false)}
                className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={batchSubmitting || selectedBookings.length === 0}
                onClick={() => void handleConfirmBatchDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-destructive px-5 py-2 text-xs font-bold text-destructive-foreground shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {batchSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete {selectedBookings.length} Booking{selectedBookings.length !== 1 ? 's' : ''}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Detail Modal ── */}
      {selectedBooking && (
        <BookingDetailPopup
          booking={selectedBooking}
          onClose={() => setSelectedBooking(null)}
          onSuccess={refetch}
        />
      )}

      {/* ── Sales Report Modal ── */}
      {salesPeriod && (
        <BookingSalesReportModal
          period={salesPeriod}
          restrictedBranchId={restrictedBranchId}
          restrictedBranchName={restrictedBranchName}
          onClose={() => setSalesPeriod(null)}
        />
      )}
    </DashboardShell>
  );
}
