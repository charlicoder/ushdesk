import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl, getNoticePath, getProxyHeaders } from '@/lib/proxy';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/whatsapp/voucher-reminder
 * Proxies → ushnotice /v1/notifications/whatsapp/voucher-reminder
 * Sends a gift voucher reminder directly via Meta WhatsApp Cloud API (+96522066603).
 */
export async function POST(req: NextRequest) {
  const baseUrl = getApiBaseUrl();
  const noticePath = getNoticePath();

  const body = await req.text();
  const headers = getProxyHeaders(req);
  headers['Content-Type'] = 'application/json';

  const gatewayUrl = `${baseUrl}${noticePath}/v1/notifications/whatsapp/voucher-reminder`;
  const isLocal = baseUrl.includes('127.0.0.1') || baseUrl.includes('localhost');
  const directUrl = isLocal ? 'http://127.0.0.1:8004/v1/notifications/whatsapp/voucher-reminder' : null;

  // Attempt 1: via Kong gateway
  try {
    const upstream = await fetch(gatewayUrl, {
      method: 'POST',
      headers,
      body,
      cache: 'no-store',
    });
    if (upstream.status !== 502 && upstream.status !== 504) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  } catch {
    // Gateway unreachable — fall back to direct local ushnotice if applicable
  }

  // Attempt 2: direct to local ushnotice
  if (directUrl) {
    try {
      const upstream = await fetch(directUrl, {
        method: 'POST',
        headers,
        body,
        cache: 'no-store',
      });
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Proxy error';
      return NextResponse.json({ detail: message }, { status: 502 });
    }
  }

  return NextResponse.json({ detail: 'Cannot reach notification service' }, { status: 502 });
}
