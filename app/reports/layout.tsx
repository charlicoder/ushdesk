'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Lock } from 'lucide-react';
import { DashboardShell } from '@/components/dashboard/shell';
import { usePermissions } from '@/hooks/use-permissions';
import { PERMISSIONS } from '@/lib/permissions';

const ROUTE_RULES: Array<{ prefix: string; permission: string; label: string }> = [
  { prefix: '/reports/overview',          permission: PERMISSIONS.REPORTS_OVERVIEW,          label: 'Reports Overview' },
  { prefix: '/reports/gift-voucher',      permission: PERMISSIONS.REPORTS_GIFT_VOUCHER,      label: 'Gift Voucher Report' },
  { prefix: '/reports/booking-sales',     permission: PERMISSIONS.REPORTS_BOOKING_SALES,     label: 'Booking Sales Report' },
  { prefix: '/reports/therapist-service', permission: PERMISSIONS.REPORTS_THERAPIST_SERVICE, label: 'Therapist Service Report' },
];

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isAdmin, can } = usePermissions();

  const matched = ROUTE_RULES.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));

  const hasAccess = isAdmin || (
    matched
      ? can(matched.permission)
      : can(PERMISSIONS.REPORTS) || ROUTE_RULES.some((r) => can(r.permission))
  );

  if (!hasAccess) {
    const requiredPerm = matched?.permission ?? PERMISSIONS.REPORTS;
    const label = matched?.label ?? 'Reports';
    return (
      <DashboardShell>
        <div className="mx-auto mt-16 max-w-md rounded-2xl border border-border/60 bg-card p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-foreground">Access Restricted</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {label} is restricted to Administrators and staff granted the{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{requiredPerm}</code>{' '}
            permission.
          </p>
        </div>
      </DashboardShell>
    );
  }

  return <>{children}</>;
}
