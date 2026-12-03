import { NextRequest, NextResponse } from 'next/server';

import { getApiBaseUrl, getBooknpayPath, getProxyHeaders } from '@/lib/proxy';
import { cachedVoucherGet } from '@/lib/voucherProxy';

export const dynamic = 'force-dynamic';

function getUpstreamUrl(): string {
  return `${getApiBaseUrl()}${getBooknpayPath()}/api/v1/vouchers/`;
}

/**
 * GET /booknpay/api/v1/vouchers
 * Proxy to upstream booknpay — returns paginated list of gift vouchers.
 * Requires employee auth token (Authorization: Bearer <token>).
 */
export async function GET(req: NextRequest) {
  // Desk list (`view=list|report`): slim, filtered, paginated rows — served through the Next.js cache.
  if (req.nextUrl.searchParams.get('view')) {
    return cachedVoucherGet(req, '/api/v1/vouchers/', 30);
  }

  const qs  = req.nextUrl.searchParams.toString();
  const base = getUpstreamUrl();
  const url = qs ? `${base}?${qs}` : base;

  try {
    const upstream = await fetch(url, {
      headers: getProxyHeaders(req),
      cache: 'no-store',
    });
    const text = await upstream.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      data = text ? { detail: text } : { detail: upstream.statusText || 'Upstream error' };
    }
    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Proxy error';
    return NextResponse.json({ detail: message }, { status: 502 });
  }
}

/**
 * POST /booknpay/api/v1/vouchers
 * Proxy to upstream booknpay — creates a new gift voucher.
 * Forwards all query params (e.g. customer_id) to the upstream.
 * Requires employee auth token (Authorization: Bearer <token>).
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));

  // Forward query params (e.g. customer_id required by app-token auth)
  const sp = new URLSearchParams(req.nextUrl.searchParams);
  if (!sp.get('customer_id') && (body.sender_id || body.sender || body.customer_id)) {
    sp.set('customer_id', String(body.sender_id || body.sender || body.customer_id));
  }
  const qs = sp.toString();
  const base = getUpstreamUrl();
  const url = qs ? `${base}?${qs}` : base;

  try {
    const upstream = await fetch(url, {
      method: 'POST',
      headers: getProxyHeaders(req),
      body: JSON.stringify(body),
    });
    const text = await upstream.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      data = text ? { detail: text } : { detail: upstream.statusText || 'Upstream error' };
    }
    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Proxy error';
    return NextResponse.json({ detail: message }, { status: 502 });
  }
}
