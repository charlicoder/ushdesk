'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Eye,
  FileSpreadsheet,
  Printer,
  Users,
  ListChecks,
  FileText,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatReportDate } from '@/lib/reportDate';
import type { Booking } from '@/components/bookings/BookingDetailPopup';
import { expandCompletedBookings, type SalesLineRow } from '@/lib/bookingSalesLines';

// ── Types ──────────────────────────────────────────────────────────────────────

export interface CommissionEligibleTherapist {
  key: string;           // lowercase clean full name (matches therapistKey in the report page)
  name: string;          // full display name
  firstName: string;
  branches: string[];
  completedSessions: number;
  completedRevenue: number;
  rate: number;          // individual commission rate (%)
}

interface Props {
  bookings: Booking[];
  fromDate: string;      // YYYY-MM-DD
  toDate: string;        // YYYY-MM-DD
  eligibleTherapists: CommissionEligibleTherapist[];
  onClose: () => void;
}

interface ResolvedLine {
  row: SalesLineRow;
  therapistKey: string;
  lineItem: string;
}

interface ReportRow {
  therapist: CommissionEligibleTherapist;
  lines: ResolvedLine[];
  baseAmount: number;
  commission: number;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const kwd = (n: number) => n.toFixed(3);
const cleanLower = (raw: unknown) =>
  String(raw ?? '').trim().replace(/\s+\.+$/, '').trim().toLowerCase();
const firstOf = (raw: unknown) => cleanLower(raw).split(/\s+/)[0] || '';

const STEPS = [
  { id: 1, label: 'Therapists', Icon: Users },
  { id: 2, label: 'Service Line Items', Icon: ListChecks },
  { id: 3, label: 'Commission Report', Icon: FileText },
] as const;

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

const escHtml = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function openPrintWindow(title: string, bodyHtml: string) {
  const w = window.open('', '_blank', 'width=1100,height=800');
  if (!w) return;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>${escHtml(title)}</title>
<style>
  *{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;font-size:12px}
  h1{font-size:18px;margin:0 0 4px} h2{font-size:14px;margin:22px 0 6px;border-bottom:1px solid #999;padding-bottom:3px}
  .meta{color:#555;margin-bottom:14px} table{width:100%;border-collapse:collapse;margin-top:6px}
  th,td{border:1px solid #ccc;padding:5px 7px;text-align:left} th{background:#f1f1f1;font-size:11px;text-transform:uppercase}
  td.n,th.n{text-align:right;font-variant-numeric:tabular-nums} tfoot td{font-weight:bold;background:#fafafa}
  .pb{page-break-inside:avoid}
  @media print{body{margin:10mm}}
</style></head><body>${bodyHtml}<script>window.onload=function(){setTimeout(function(){window.print()},250)}</script></body></html>`);
  w.document.close();
}

// ── Component ──────────────────────────────────────────────────────────────────

export function TherapistCommissionWizard({ bookings, fromDate, toDate, eligibleTherapists, onClose }: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedTherapists, setSelectedTherapists] = useState<Set<string>>(
    () => new Set(eligibleTherapists.map((t) => t.key)),
  );
  // Default = all line items selected → track exclusions only
  const [excludedLines, setExcludedLines] = useState<Set<string>>(new Set());
  const [viewTherapistKey, setViewTherapistKey] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (viewTherapistKey) setViewTherapistKey(null);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, viewTherapistKey]);

  const periodLabel = `${formatReportDate(fromDate)} – ${formatReportDate(toDate)}`;

  // All completed & paid booking line items inside the selected date range (identical to Booking Sales Report)
  const dateRangeRows = useMemo(
    () =>
      expandCompletedBookings(bookings).filter(
        (r) => (!fromDate || r.dateIso >= fromDate) && (!toDate || r.dateIso <= toDate),
      ),
    [bookings, fromDate, toDate],
  );

  const eligibleByKey = useMemo(() => {
    const m = new Map<string, CommissionEligibleTherapist>();
    eligibleTherapists.forEach((t) => m.set(t.key, t));
    return m;
  }, [eligibleTherapists]);

  // Resolve every line item to an eligible therapist (full-name match first, unique first-name fallback)
  const resolvedLines = useMemo<ResolvedLine[]>(() => {
    const firstCounts = new Map<string, string[]>();
    eligibleTherapists.forEach((t) => {
      const f = firstOf(t.name);
      firstCounts.set(f, [...(firstCounts.get(f) ?? []), t.key]);
    });
    const out: ResolvedLine[] = [];
    for (const row of dateRangeRows) {
      let key = cleanLower(row.therapistFullName);
      if (!eligibleByKey.has(key)) {
        const cands = firstCounts.get(firstOf(row.therapistList[0] ?? row.therapistFullName)) ?? [];
        key = cands.length === 1 ? cands[0] : '';
      }
      if (!key || !eligibleByKey.has(key)) continue;
      out.push({ row, therapistKey: key, lineItem: row.descriptionLines.join(' ') || row.description });
    }
    return out;
  }, [dateRangeRows, eligibleTherapists, eligibleByKey]);

  const step2Groups = useMemo(() => {
    const groups = new Map<string, ResolvedLine[]>();
    for (const l of resolvedLines) {
      if (!selectedTherapists.has(l.therapistKey)) continue;
      groups.set(l.therapistKey, [...(groups.get(l.therapistKey) ?? []), l]);
    }
    return eligibleTherapists
      .filter((t) => groups.has(t.key))
      .map((t) => ({ therapist: t, lines: groups.get(t.key)! }));
  }, [resolvedLines, selectedTherapists, eligibleTherapists]);

  const reportRows = useMemo<ReportRow[]>(
    () =>
      step2Groups
        .map(({ therapist, lines }) => {
          const chosen = lines.filter((l) => !excludedLines.has(l.row.key));
          const baseAmount = round3(chosen.reduce((s, l) => s + l.row.total, 0));
          return {
            therapist,
            lines: chosen,
            baseAmount,
            commission: round3((baseAmount * therapist.rate) / 100),
          };
        })
        .filter((r) => r.lines.length > 0),
    [step2Groups, excludedLines],
  );

  const totals = useMemo(
    () => ({
      items: reportRows.reduce((s, r) => s + r.lines.length, 0),
      base: round3(reportRows.reduce((s, r) => s + r.baseAmount, 0)),
      commission: round3(reportRows.reduce((s, r) => s + r.commission, 0)),
    }),
    [reportRows],
  );

  const selectedLineCount = step2Groups.reduce(
    (s, g) => s + g.lines.filter((l) => !excludedLines.has(l.row.key)).length,
    0,
  );

  const allTherapistsSelected = eligibleTherapists.length > 0 && selectedTherapists.size === eligibleTherapists.length;

  const toggleTherapist = (key: string) =>
    setSelectedTherapists((prev) => {
      const n = new Set(prev);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const toggleLine = (key: string) =>
    setExcludedLines((prev) => {
      const n = new Set(prev);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const toggleGroup = (lines: ResolvedLine[], select: boolean) =>
    setExcludedLines((prev) => {
      const n = new Set(prev);
      lines.forEach((l) => (select ? n.delete(l.row.key) : n.add(l.row.key)));
      return n;
    });

  // ── Export / Print ──────────────────────────────────────────────────────────

  const exportSummaryCsv = () =>
    downloadCsv(
      `service-commission-summary-${fromDate}-to-${toDate}.csv`,
      ['Therapist', 'Commission Rate (%)', 'Selected Line Items', 'Service Amount (KWD)', 'Commission (KWD)'],
      [
        ...reportRows.map((r) => [
          r.therapist.name, r.therapist.rate.toFixed(2), r.lines.length, kwd(r.baseAmount), kwd(r.commission),
        ]),
        ['TOTAL', '', totals.items, kwd(totals.base), kwd(totals.commission)],
      ],
    );

  const exportAllRecordsCsv = () =>
    downloadCsv(
      `service-commission-records-${fromDate}-to-${toDate}.csv`,
      ['Therapist', 'Rate (%)', 'Date', 'Booking #', 'Customer', 'Branch', 'Line Item', 'Amount (KWD)', 'Commission (KWD)'],
      reportRows.flatMap((r) =>
        r.lines.map((l) => [
          r.therapist.name,
          r.therapist.rate.toFixed(2),
          l.row.dateDisplay,
          l.row.document,
          l.row.client,
          l.row.branchName,
          l.lineItem,
          kwd(l.row.total),
          kwd(round3((l.row.total * r.therapist.rate) / 100)),
        ]),
      ),
    );

  const buildDetailTable = (r: ReportRow) => `
    <div class="pb"><h2>${escHtml(r.therapist.name)} — Rate ${r.therapist.rate.toFixed(2)}%</h2>
    <table><thead><tr><th>Date</th><th>Booking #</th><th>Line Item</th><th class="n">Amount (KWD)</th><th class="n">Commission (KWD)</th></tr></thead><tbody>
    ${r.lines
      .map(
        (l) => `<tr><td>${escHtml(l.row.dateDisplay)}</td><td>${escHtml(l.row.document)}</td><td>${escHtml(l.lineItem)}</td>
      <td class="n">${kwd(l.row.total)}</td><td class="n">${kwd(round3((l.row.total * r.therapist.rate) / 100))}</td></tr>`,
      )
      .join('')}
    </tbody><tfoot><tr><td colspan="3">Total (${r.lines.length} items)</td><td class="n">${kwd(r.baseAmount)}</td><td class="n">${kwd(r.commission)}</td></tr></tfoot></table></div>`;

  const printReport = (only?: ReportRow) => {
    const rowsToPrint = only ? [only] : reportRows;
    const head = `<h1>Service Commission Report</h1><div class="meta">Period: ${escHtml(periodLabel)} · Therapists: ${rowsToPrint.length} · Generated: ${escHtml(formatReportDate(new Date().toLocaleDateString('en-CA')))}</div>`;
    const summary = only
      ? ''
      : `<table><thead><tr><th>Therapist</th><th class="n">Rate (%)</th><th class="n">Line Items</th><th class="n">Service Amount (KWD)</th><th class="n">Commission (KWD)</th></tr></thead><tbody>
      ${rowsToPrint
        .map(
          (r) => `<tr><td>${escHtml(r.therapist.name)}</td><td class="n">${r.therapist.rate.toFixed(2)}</td><td class="n">${r.lines.length}</td><td class="n">${kwd(r.baseAmount)}</td><td class="n">${kwd(r.commission)}</td></tr>`,
        )
        .join('')}
      </tbody><tfoot><tr><td>TOTAL</td><td></td><td class="n">${totals.items}</td><td class="n">${kwd(totals.base)}</td><td class="n">${kwd(totals.commission)}</td></tr></tfoot></table>`;
    openPrintWindow('Service Commission Report', head + summary + rowsToPrint.map(buildDetailTable).join(''));
  };

  const viewRow = viewTherapistKey ? reportRows.find((r) => r.therapist.key === viewTherapistKey) ?? null : null;

  // ── Render ──────────────────────────────────────────────────────────────────

  const canNext = step === 1 ? selectedTherapists.size > 0 : step === 2 ? selectedLineCount > 0 : false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="shrink-0 border-b border-border/60 bg-gradient-to-r from-primary/15 via-primary/5 to-emerald-500/10 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-foreground">Generate Service Commission Report</h3>
              <p className="text-xs text-muted-foreground">Salary period: <strong className="text-foreground">{periodLabel}</strong></p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-card/80 text-muted-foreground hover:bg-muted cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <ol className="mt-4 flex flex-wrap items-center gap-2">
            {STEPS.map(({ id, label, Icon }) => (
              <li
                key={id}
                className={cn(
                  'flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold',
                  step === id
                    ? 'border-primary bg-primary text-primary-foreground'
                    : step > id
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-border bg-card text-muted-foreground',
                )}
              >
                {step > id ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                <span>Step {id}: {label}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* STEP 1 */}
          {step === 1 && (
            <div>
              <p className="mb-3 text-xs text-muted-foreground">
                Therapists with completed services in this period are listed below. Uncheck anyone who should not receive service commission this month.
              </p>
              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/60 bg-muted/40 text-[10px] font-bold uppercase text-muted-foreground">
                    <tr>
                      <th className="w-10 p-3">
                        <input
                          type="checkbox"
                          aria-label="Select all therapists"
                          checked={allTherapistsSelected}
                          onChange={(e) =>
                            setSelectedTherapists(e.target.checked ? new Set(eligibleTherapists.map((t) => t.key)) : new Set())
                          }
                          className="h-4 w-4 cursor-pointer accent-primary"
                        />
                      </th>
                      <th className="p-3">Therapist</th>
                      <th className="p-3">Branches</th>
                      <th className="p-3 text-right">Completed Sessions</th>
                      <th className="p-3 text-right">Completed Revenue</th>
                      <th className="p-3 text-right">Commission Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {eligibleTherapists.map((t) => (
                      <tr
                        key={t.key}
                        onClick={() => toggleTherapist(t.key)}
                        className="cursor-pointer hover:bg-muted/30"
                      >
                        <td className="p-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedTherapists.has(t.key)}
                            onChange={() => toggleTherapist(t.key)}
                            className="h-4 w-4 cursor-pointer accent-primary"
                          />
                        </td>
                        <td className="p-3 font-bold text-foreground">{t.name}</td>
                        <td className="p-3 text-muted-foreground">{t.branches.join(' · ') || '—'}</td>
                        <td className="p-3 text-right font-mono">{t.completedSessions}</td>
                        <td className="p-3 text-right font-mono">{kwd(t.completedRevenue)}</td>
                        <td className="p-3 text-right font-mono font-bold text-primary">{t.rate.toFixed(2)}%</td>
                      </tr>
                    ))}
                    {eligibleTherapists.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-10 text-center text-muted-foreground">
                          No therapists with completed services in the selected date range.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Completed &amp; paid booking line items (same split as Booking Sales Report). Uncheck any line item that should
                <strong> not</strong> earn commission.
              </p>
              {step2Groups.map(({ therapist, lines }) => {
                const chosen = lines.filter((l) => !excludedLines.has(l.row.key));
                const allOn = chosen.length === lines.length;
                const sum = round3(chosen.reduce((s, l) => s + l.row.total, 0));
                return (
                  <div key={therapist.key} className="overflow-hidden rounded-2xl border border-border/60">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-4 py-2.5">
                      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-foreground">
                        <input
                          type="checkbox"
                          checked={allOn}
                          onChange={(e) => toggleGroup(lines, e.target.checked)}
                          className="h-4 w-4 cursor-pointer accent-primary"
                        />
                        {therapist.name}
                        <span className="text-[11px] font-semibold text-primary">({therapist.rate.toFixed(2)}%)</span>
                      </label>
                      <span className="text-[11px] text-muted-foreground">
                        {chosen.length}/{lines.length} selected · <strong className="text-foreground">{kwd(sum)} KWD</strong>
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border/50 text-[10px] font-bold uppercase text-muted-foreground">
                          <tr>
                            <th className="w-10 p-2.5" />
                            <th className="p-2.5">Line Item / Service</th>
                            <th className="p-2.5">Therapist</th>
                            <th className="p-2.5">Booking</th>
                            <th className="p-2.5 text-right">Amount (KWD)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/40">
                          {lines.map((l) => {
                            const on = !excludedLines.has(l.row.key);
                            return (
                              <tr
                                key={l.row.key}
                                onClick={() => toggleLine(l.row.key)}
                                className={cn('cursor-pointer hover:bg-muted/30', !on && 'opacity-50')}
                              >
                                <td className="p-2.5" onClick={(e) => e.stopPropagation()}>
                                  <input
                                    type="checkbox"
                                    checked={on}
                                    onChange={() => toggleLine(l.row.key)}
                                    className="h-4 w-4 cursor-pointer accent-primary"
                                  />
                                </td>
                                <td className="p-2.5 font-medium text-foreground">{l.lineItem}</td>
                                <td className="p-2.5 text-muted-foreground">{therapist.name}</td>
                                <td className="p-2.5 font-mono text-[11px] text-muted-foreground">
                                  {l.row.document}
                                  <span className="block text-[10px]">{l.row.dateDisplay}</span>
                                </td>
                                <td className="p-2.5 text-right font-mono font-semibold text-foreground">{kwd(l.row.total)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
              {step2Groups.length === 0 && (
                <div className="rounded-2xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
                  No completed &amp; paid line items found for the selected therapists in this period.
                </div>
              )}
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { l: 'Therapists', v: String(reportRows.length) },
                  { l: 'Line Items', v: String(totals.items) },
                  { l: 'Service Amount', v: `${kwd(totals.base)} KWD` },
                  { l: 'Total Commission', v: `${kwd(totals.commission)} KWD`, hi: true },
                ].map((k) => (
                  <div key={k.l} className="rounded-2xl border border-border/60 bg-background/60 p-3">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{k.l}</p>
                    <p className={cn('mt-1 font-mono text-base font-extrabold', k.hi ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground')}>
                      {k.v}
                    </p>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/60 bg-muted/40 text-[10px] font-bold uppercase text-muted-foreground">
                    <tr>
                      <th className="p-3">Therapist</th>
                      <th className="p-3 text-right">Rate</th>
                      <th className="p-3 text-right">Line Items</th>
                      <th className="p-3 text-right">Service Amount (KWD)</th>
                      <th className="p-3 text-right">Commission (KWD)</th>
                      <th className="p-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {reportRows.map((r) => (
                      <tr key={r.therapist.key} className="hover:bg-muted/30">
                        <td className="p-3 font-bold text-foreground">{r.therapist.name}</td>
                        <td className="p-3 text-right font-mono">{r.therapist.rate.toFixed(2)}%</td>
                        <td className="p-3 text-right font-mono">{r.lines.length}</td>
                        <td className="p-3 text-right font-mono">{kwd(r.baseAmount)}</td>
                        <td className="p-3 text-right font-mono font-extrabold text-emerald-600 dark:text-emerald-400">{kwd(r.commission)}</td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => setViewTherapistKey(r.therapist.key)}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-semibold hover:bg-primary hover:text-primary-foreground hover:border-primary transition cursor-pointer"
                          >
                            <Eye className="h-3 w-3" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                    {reportRows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-10 text-center text-muted-foreground">No line items selected.</td>
                      </tr>
                    )}
                  </tbody>
                  {reportRows.length > 0 && (
                    <tfoot className="border-t-2 border-border bg-muted/30 text-xs font-extrabold">
                      <tr>
                        <td className="p-3">TOTAL</td>
                        <td className="p-3" />
                        <td className="p-3 text-right font-mono">{totals.items}</td>
                        <td className="p-3 text-right font-mono">{kwd(totals.base)}</td>
                        <td className="p-3 text-right font-mono text-emerald-600 dark:text-emerald-400">{kwd(totals.commission)}</td>
                        <td className="p-3" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-5 py-3">
          <button
            type="button"
            onClick={() => (step === 1 ? onClose() : setStep((step - 1) as 1 | 2))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-bold hover:bg-muted cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {step === 1 ? 'Cancel' : 'Back'}
          </button>

          {step < 3 ? (
            <button
              type="button"
              disabled={!canNext}
              onClick={() => setStep((step + 1) as 2 | 3)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {step === 1 ? `Next (${selectedTherapists.size} selected)` : `Generate Report (${selectedLineCount} items)`}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={reportRows.length === 0}
                onClick={exportSummaryCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-bold hover:bg-muted disabled:opacity-50 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export Summary
              </button>
              <button
                type="button"
                disabled={reportRows.length === 0}
                onClick={exportAllRecordsCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-bold hover:bg-muted disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Export All Records
              </button>
              <button
                type="button"
                disabled={reportRows.length === 0}
                onClick={() => printReport()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Print All
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Per-therapist detail popup */}
      {viewRow && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-3 sm:p-4"
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) setViewTherapistKey(null);
          }}
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-border/60 p-4">
              <div>
                <h4 className="text-base font-extrabold text-foreground">{viewRow.therapist.name}</h4>
                <p className="text-xs text-muted-foreground">
                  {periodLabel} · Rate {viewRow.therapist.rate.toFixed(2)}% · {viewRow.lines.length} line items
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => printReport(viewRow)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-bold hover:bg-muted cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setViewTherapistKey(null)}
                  aria-label="Close details"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-border text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border/60 text-[10px] font-bold uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Booking #</th>
                    <th className="p-2.5">Line Item</th>
                    <th className="p-2.5 text-right">Amount</th>
                    <th className="p-2.5 text-right">Commission</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {viewRow.lines.map((l) => (
                    <tr key={l.row.key}>
                      <td className="p-2.5 whitespace-nowrap text-muted-foreground">{l.row.dateDisplay}</td>
                      <td className="p-2.5 font-mono text-[11px] text-primary">{l.row.document}</td>
                      <td className="p-2.5 font-medium text-foreground">{l.lineItem}</td>
                      <td className="p-2.5 text-right font-mono">{kwd(l.row.total)}</td>
                      <td className="p-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {kwd(round3((l.row.total * viewRow.therapist.rate) / 100))}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-border text-xs font-extrabold">
                  <tr>
                    <td className="p-2.5" colSpan={3}>Total</td>
                    <td className="p-2.5 text-right font-mono">{kwd(viewRow.baseAmount)}</td>
                    <td className="p-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400">{kwd(viewRow.commission)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
