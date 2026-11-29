'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface FormattedBookingError {
  title: string;
  message: string;
  details: string[];
}

/**
 * Normalizes raw API/JSON/validation error strings into a clean, user-friendly
 * title, primary message, and optional detail bullets.
 *
 * Example:
 *   `{"code":"HTTP_ERROR","message":"sessions[1]: overlaps the previous session.","detail":null}`
 *   → title: "Session Time Overlap"
 *     message: "Session 2 overlaps with the previous session. Please adjust the session start time."
 */
export function formatBookingErrorMessage(raw: unknown): FormattedBookingError {
  let text = typeof raw === 'string' ? raw.trim() : raw instanceof Error ? raw.message : String(raw ?? '').trim();
  const details: string[] = [];

  // Try extracting structured JSON payloads (including nested JSON or prefixes like "HTTP 422: {...}")
  const tryParseJson = (s: string): any => {
    const trimmed = s.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return null;
      }
    }
    const braceIdx = trimmed.indexOf('{');
    if (braceIdx >= 0) {
      try {
        return JSON.parse(trimmed.slice(braceIdx));
      } catch {
        return null;
      }
    }
    return null;
  };

  const extractFromObj = (obj: any): string => {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    if (Array.isArray(obj)) {
      const msgs = obj
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object') {
            const loc = Array.isArray(item.loc)
              ? item.loc.filter((p: unknown) => p !== 'body' && p !== 'query').join('.')
              : '';
            const msg = String(item.msg || item.message || item.detail || '').trim();
            return loc && msg ? `${loc}: ${msg}` : msg || extractFromObj(item);
          }
          return '';
        })
        .filter(Boolean);
      if (msgs.length > 1) {
        details.push(...msgs.slice(1));
      }
      return msgs[0] || '';
    }
    if (typeof obj === 'object') {
      const candidates = [
        obj.message,
        obj.detail,
        obj.error_message,
        obj.error,
        obj.errors,
        obj.non_field_errors,
      ];
      for (const c of candidates) {
        if (c == null || c === '') continue;
        const extracted = extractFromObj(c);
        if (extracted) return extracted;
      }
      // Fallback: field-level validation dict e.g. { field: ["msg"] }
      const fieldMsgs: string[] = [];
      for (const [k, v] of Object.entries(obj)) {
        if (['code', 'status', 'status_code', 'success'].includes(k)) continue;
        if (v == null || v === '') continue;
        const valStr = extractFromObj(v);
        if (valStr) fieldMsgs.push(`${k.replace(/_/g, ' ')}: ${valStr}`);
      }
      if (fieldMsgs.length > 0) {
        if (fieldMsgs.length > 1) details.push(...fieldMsgs.slice(1));
        return fieldMsgs[0];
      }
    }
    return '';
  };

  const parsed = tryParseJson(text);
  if (parsed) {
    const extracted = extractFromObj(parsed);
    if (extracted) {
      // Handle double-encoded JSON inside `message` / `detail`
      const nested = tryParseJson(extracted);
      text = nested ? (extractFromObj(nested) || extracted) : extracted;
    }
  }

  // Humanize technical field references like "sessions[1]: overlaps the previous session."
  const humanizeLine = (line: string): string => {
    let s = line.trim();
    // Convert 0-based sessions[N] to 1-based "Session N+1"
    s = s.replace(/\bsessions\[(\d+)\]\s*:\s*/gi, (_, idx) => `Session ${Number(idx) + 1}: `);
    s = s.replace(/\bsessions\.(\d+)\.(\w+)\s*:\s*/gi, (_, idx, field) => `Session ${Number(idx) + 1} (${field.replace(/_/g, ' ')}): `);
    // Polish common overlap wording
    if (/Session (\d+):\s*overlaps the previous session\.?/i.test(s)) {
      s = s.replace(
        /Session (\d+):\s*overlaps the previous session\.?/i,
        (_, num) => `Session ${num} overlaps with the previous session. Please adjust the session start time.`,
      );
    }
    // Strip leading "Value error, " from Pydantic v2 messages
    s = s.replace(/^Value error,\s*/i, '');
    return s;
  };

  const cleanMessage = humanizeLine(text) || 'Something went wrong while completing this request. Please check your details and try again.';
  const cleanDetails = details.map(humanizeLine).filter((d) => d && d !== cleanMessage);

  // Pick a clear, contextual alert title
  const lower = cleanMessage.toLowerCase();
  let title = 'Booking Error';
  if (lower.includes('overlap')) {
    title = 'Session Time Overlap';
  } else if (lower.includes('already booked') || lower.includes('not available') || lower.includes('double booking') || lower.includes('slot')) {
    title = 'Time Slot Unavailable';
  } else if (lower.includes('voucher')) {
    title = 'Gift Voucher Error';
  } else if (lower.includes('discount')) {
    title = 'Discount Validation Error';
  } else if (lower.includes('customer')) {
    title = 'Customer Required';
  } else if (lower.includes('therapist')) {
    title = 'Therapist Unavailable';
  } else if (lower.includes('package')) {
    title = 'Package Requirement';
  } else if (lower.includes('payment')) {
    title = 'Payment Error';
  }

  return {
    title,
    message: cleanMessage,
    details: cleanDetails,
  };
}

interface BookingErrorAlertModalProps {
  error: string | null | undefined;
  onClose: () => void;
  titleOverride?: string;
}

export function BookingErrorAlertModal({
  error,
  onClose,
  titleOverride,
}: BookingErrorAlertModalProps) {
  useEffect(() => {
    if (!error) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [error, onClose]);

  if (!error) return null;

  const formatted = formatBookingErrorMessage(error);
  const title = titleOverride || formatted.title;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="booking-error-alert-title"
      aria-describedby="booking-error-alert-desc"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
        onClick={onClose}
      />

      {/* Alert Card */}
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-rose-500/30 bg-card shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        {/* Top accent bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-red-500 to-amber-500" />

        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <div className="min-w-0 flex-1 pt-0.5">
              <h3
                id="booking-error-alert-title"
                className="text-base font-extrabold tracking-tight text-foreground"
              >
                {title}
              </h3>
              <p
                id="booking-error-alert-desc"
                className="mt-1.5 text-sm leading-relaxed text-muted-foreground break-words"
              >
                {formatted.message}
              </p>

              {formatted.details.length > 0 && (
                <ul className="mt-3 space-y-1 rounded-xl border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 list-disc list-inside">
                  {formatted.details.map((d, idx) => (
                    <li key={idx} className="leading-snug">
                      {d}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close alert"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-5 py-2.5 text-xs font-bold shadow-sm transition active:scale-95 cursor-pointer"
            >
              OK, Got It
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
