'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Gift,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { authedFetch } from '@/lib/authedFetch';
import { cn } from '@/lib/utils';

export interface BookingInvoiceEntry {
  invoice_id?: string | null;
  invoice_name?: string | null;
  invoice_role?: string;
  state?: string;
  amount_total: number;
  amount_paid: number;
  amount_residual: number;
  currency_code?: string;
  invoice_date?: string | null;
  notes?: string | null;
  payment_id?: string | null;
  payment_number?: string | null;
  payment_status?: string | null;
  payment_method?: string | null;
  settled_by_voucher_invoice_name?: string | null;
  settled_by_voucher_number?: string | null;
}

interface Props {
  bookingId: string;
  bookingStatus?: string;
  canAddExtraService?: boolean;
  onChanged?: () => void;
}

const kwd = (n: number) => `${Number(n || 0).toFixed(3)} KWD`;

export function BookingInvoicesPanel({
  bookingId,
  bookingStatus,
  canAddExtraService = true,
  onChanged,
}: Props) {
  const [invoices, setInvoices] = useState<BookingInvoiceEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add extra service form
  const [showAddForm, setShowAddForm] = useState(false);
  const [svcName, setSvcName] = useState('');
  const [svcPrice, setSvcPrice] = useState('');
  const [svcDuration, setSvcDuration] = useState('60');
  const [svcNotes, setSvcNotes] = useState('');
  const [submittingAdd, setSubmittingAdd] = useState(false);

  // Pay pending supplementary invoice inline state
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<'knet' | 'cash' | 'card'>('knet');
  const [payRef, setPayRef] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  const loadInvoices = useCallback(async () => {
    if (!bookingId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/booknpay/api/v1/bookings/${bookingId}/invoices/`);
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        setInvoices(Array.isArray(json?.invoices) ? json.invoices : []);
      }
    } catch {
      // silent fallback
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = parseFloat(svcPrice);
    if (!svcName.trim() || isNaN(priceNum) || priceNum <= 0) {
      setError('Please enter a valid service name and price (> 0).');
      return;
    }
    setSubmittingAdd(true);
    setError(null);
    try {
      const res = await authedFetch(`/booknpay/api/v1/bookings/${bookingId}/additional-services/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          services: [
            {
              service_name: svcName.trim(),
              price: priceNum,
              duration_minutes: parseInt(svcDuration, 10) || 60,
              notes: svcNotes.trim() || undefined,
            },
          ],
          notes: svcNotes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || json?.detail || 'Failed to add extra service');
      }
      setSvcName('');
      setSvcPrice('');
      setSvcDuration('60');
      setSvcNotes('');
      setShowAddForm(false);
      await loadInvoices();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add extra service');
    } finally {
      setSubmittingAdd(false);
    }
  };

  const handlePayExtra = async (paymentId: string) => {
    setSubmittingPay(true);
    setError(null);
    try {
      const res = await authedFetch(
        `/booknpay/api/v1/bookings/${bookingId}/additional-services/${paymentId}/pay/`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            payment_method: payMethod,
            payment_provider: payMethod === 'cash' ? 'cash_desk' : 'knet_pos',
            transaction_reference: payRef.trim() || undefined,
          }),
        },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || json?.detail || 'Failed to record payment');
      }
      setPayingId(null);
      setPayRef('');
      await loadInvoices();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSubmittingPay(false);
    }
  };

  const isClosed = ['cancelled', 'refunded', 'no_show'].includes(
    String(bookingStatus || '').toLowerCase(),
  );

  return (
    <div className="mt-3 rounded-xl border border-border/50 bg-card/80 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          <span className="text-xs font-bold uppercase tracking-wider text-foreground">
            Booking Invoices &amp; Payments ({invoices.length})
          </span>
        </div>
        {canAddExtraService && !isClosed && (
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground hover:opacity-90 transition cursor-pointer"
          >
            {showAddForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {showAddForm ? 'Close' : 'Add Extra Service'}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">
          {error}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAddService}
          className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2.5"
        >
          <p className="text-[11px] font-bold text-foreground">
            Add Non-Voucher Extra Service (creates a new Pending invoice &amp; payment)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Service / Add-on name *"
              value={svcName}
              onChange={(e) => setSvcName(e.target.value)}
              required
              className="rounded-lg border border-border/60 bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
            />
            <input
              type="number"
              step="0.001"
              min="0.001"
              placeholder="Price (KWD) *"
              value={svcPrice}
              onChange={(e) => setSvcPrice(e.target.value)}
              required
              className="rounded-lg border border-border/60 bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
            />
            <input
              type="number"
              min="5"
              step="5"
              placeholder="Duration (mins)"
              value={svcDuration}
              onChange={(e) => setSvcDuration(e.target.value)}
              className="rounded-lg border border-border/60 bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Optional notes"
              value={svcNotes}
              onChange={(e) => setSvcNotes(e.target.value)}
              className="flex-1 rounded-lg border border-border/60 bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={submittingAdd}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submittingAdd && <Loader2 className="h-3 w-3 animate-spin" />}
              Create Invoice
            </button>
          </div>
        </form>
      )}

      {loading && invoices.length === 0 ? (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5 py-1">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading invoices...
        </p>
      ) : invoices.length === 0 ? (
        <p className="text-xs text-muted-foreground italic">No separate invoice records linked yet.</p>
      ) : (
        <div className="space-y-2">
          {invoices.map((inv, idx) => {
            const isPaid =
              inv.state === 'paid' ||
              ['paid', 'success'].includes(String(inv.payment_status || '').toLowerCase());
            const isVoucher = inv.invoice_role === 'voucher_redemption';
            const isExtra = inv.invoice_role === 'additional_service';

            return (
              <div
                key={inv.invoice_id || inv.payment_id || idx}
                className="rounded-xl border border-border/50 bg-background p-2.5 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-foreground">
                      {inv.invoice_name || 'Pending Invoice'}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                        isVoucher
                          ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                          : isExtra
                          ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {isVoucher ? 'Voucher Redemption' : isExtra ? 'Additional Service' : 'Standard'}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                        isPaid
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
                      )}
                    >
                      {isPaid ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {isPaid ? 'Paid' : 'Pending'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono font-extrabold text-foreground">
                      {kwd(inv.amount_total)}
                    </span>
                    {!isPaid && inv.payment_id && (
                      <button
                        type="button"
                        onClick={() => setPayingId(payingId === inv.payment_id ? null : inv.payment_id!)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                      >
                        <CreditCard className="h-3 w-3" />
                        Pay Now
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                  {inv.payment_number && (
                    <span>
                      Payment: <span className="font-mono font-semibold text-foreground">{inv.payment_number}</span>
                    </span>
                  )}
                  {inv.settled_by_voucher_invoice_name && (
                    <span className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-300 font-medium">
                      <Gift className="h-3 w-3" />
                      Settled via Voucher Invoice {inv.settled_by_voucher_invoice_name}
                      {inv.settled_by_voucher_number ? ` (${inv.settled_by_voucher_number})` : ''}
                    </span>
                  )}
                  {inv.notes && <span className="truncate max-w-md">{inv.notes}</span>}
                </div>

                {payingId === inv.payment_id && inv.payment_id && (
                  <div className="mt-2 pt-2 border-t border-border/40 flex flex-wrap items-center gap-2">
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as 'knet' | 'cash' | 'card')}
                      className="rounded-lg border border-border/60 bg-card px-2 py-1 text-xs"
                    >
                      <option value="knet">KNET POS</option>
                      <option value="cash">Cash</option>
                      <option value="card">Credit / Debit Card</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Ref / Auth code (optional)"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      className="flex-1 min-w-[140px] rounded-lg border border-border/60 bg-card px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={submittingPay}
                      onClick={() => void handlePayExtra(inv.payment_id!)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      {submittingPay && <Loader2 className="h-3 w-3 animate-spin" />}
                      Confirm Paid
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
