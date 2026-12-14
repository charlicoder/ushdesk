/**
 * RBAC Permission constants and helper utilities for USH Desk.
 *
 * Permission format: deskmenu.<section>[.<subsection>]
 *
 * Admins bypass all permission checks.
 * Employees must have explicit permissions assigned.
 */

// ─── Permission Keys ──────────────────────────────────────────────────────────

export const PERMISSIONS = {
  // ── Top-level menus ──────────────────────────────────────────────────────────
  APPOINTMENTS: 'deskmenu.appointments',
  BOOKINGS:     'deskmenu.bookings',
  USHSPA:       'deskmenu.ushspa',
  FINANCE:      'deskmenu.finance',
  VENDORS:      'deskmenu.vendors',
  SETTINGS:     'deskmenu.settings',
  OVERVIEW:     'deskmenu.overview',

  // ── Appointments submenus ────────────────────────────────────────────────────
  APPOINTMENTS_THERAPIST_SCHEDULE:  'deskmenu.appointments.therapist_schedule',
  APPOINTMENTS_BRANCH_APPOINTMENTS: 'deskmenu.appointments.branch_appointments',
  APPOINTMENTS_HOME_SERVICE:        'deskmenu.appointments.home_service',
  APPOINTMENTS_GIFT_VOUCHER:        'deskmenu.appointments.gift_voucher',
  APPOINTMENTS_GIFT_VOUCHER_EDIT:          'deskmenu.appointments.gift_voucher.edit',
  APPOINTMENTS_GIFT_VOUCHER_DELETE:        'deskmenu.appointments.gift_voucher.delete',
  APPOINTMENTS_GIFT_VOUCHER_UPDATE_STATUS: 'deskmenu.appointments.gift_voucher.update_status',
  APPOINTMENTS_GIFT_VOUCHER_REPORT:        'deskmenu.appointments.gift_voucher.report',
  APPOINTMENTS_GIFT_VOUCHER_DISCOUNT:      'deskmenu.appointments.gift_voucher.discount',

  // ── Bookings submenus ────────────────────────────────────────────────────────
  BOOKINGS_BOOKING_LIST:         'deskmenu.bookings.booking_list',
  BOOKINGS_COURSE_SUBSCRIPTIONS: 'deskmenu.bookings.course_subscriptions',
  BOOKINGS_PAYMENTS:             'deskmenu.bookings.payments',
  BOOKINGS_REFUNDS:              'deskmenu.bookings.refunds',
  BOOKINGS_BOOKING_REPORT:       'deskmenu.bookings.booking_report',
  BOOKINGS_DISCOUNT:             'deskmenu.bookings.discount',
  BOOKINGS_RESCHEDULE:           'deskmenu.bookings.reschedule',
  BOOKINGS_CANCEL:               'deskmenu.bookings.cancel',
  BOOKINGS_MAKE_PAYMENT:         'deskmenu.bookings.make_payment',
  BOOKINGS_ADVANCE_STATUS:       'deskmenu.bookings.advance_status',
  BOOKINGS_NO_SHOW:              'deskmenu.bookings.no_show',
  BOOKINGS_PRINT_RECEIPT:        'deskmenu.bookings.print_receipt',

  // ── UshSpa submenus ──────────────────────────────────────────────────────────
  USHSPA_BRANCHES:          'deskmenu.ushspa.branches',
  USHSPA_CUSTOMERS:               'deskmenu.ushspa.customers',
  USHSPA_CUSTOMERS_EDIT:          'deskmenu.ushspa.customers.edit',
  USHSPA_CUSTOMERS_DELETE:        'deskmenu.ushspa.customers.delete',
  USHSPA_CUSTOMERS_UPDATE_STATUS: 'deskmenu.ushspa.customers.update_status',
  USHSPA_CUSTOMERS_SEND_MESSAGE:  'deskmenu.ushspa.customers.send_message',
  USHSPA_CUSTOMERS_DOWNLOAD_CSV:  'deskmenu.ushspa.customers.download_csv',
  USHSPA_EMPLOYEES:         'deskmenu.ushspa.employees',
  USHSPA_EMPLOYEES_EDIT:    'deskmenu.ushspa.employees.edit',
  USHSPA_LEAVE_MANAGEMENT:  'deskmenu.ushspa.leave_management',
  USHSPA_WORKING_HOURS:     'deskmenu.ushspa.working_hours',
  USHSPA_PRODUCTS:          'deskmenu.ushspa.products',
  USHSPA_SERVICES:          'deskmenu.ushspa.services',
  USHSPA_COURSES:           'deskmenu.ushspa.courses',
  USHSPA_COURSES_EDIT:      'deskmenu.ushspa.courses.edit',
  USHSPA_FEEDBACK:          'deskmenu.ushspa.feedback',

  // ── Finance submenus ─────────────────────────────────────────────────────────
  FINANCE_OVERVIEW:           'deskmenu.finance.overview',
  FINANCE_INVOICES_AND_BILLS: 'deskmenu.finance.invoices_and_bills',
  FINANCE_JOURNAL_ENTRIES:    'deskmenu.finance.journal_entries',
  FINANCE_CHART_OF_ACCOUNTS:  'deskmenu.finance.chart_of_accounts',
  FINANCE_BANKING_AND_CASH:   'deskmenu.finance.banking_and_cash',
  FINANCE_BUDGETS_AND_PLANNING: 'deskmenu.finance.budgets_and_planning',
  FINANCE_FINANCIAL_REPORTS:  'deskmenu.finance.financial_reports',
  FINANCE_PARTNERS:           'deskmenu.finance.partners',
  FINANCE_TAXES_AND_FISCAL:   'deskmenu.finance.taxes_and_fiscal',
  FINANCE_FIXED_ASSETS:       'deskmenu.finance.fixed_assets',
  FINANCE_JOURNALS:           'deskmenu.finance.journals',
  FINANCE_GENERAL_LEDGER:     'deskmenu.finance.general_ledger',
  FINANCE_FISCAL_PERIODS:     'deskmenu.finance.fiscal_periods',
  FINANCE_COMPANIES:          'deskmenu.finance.companies',
  FINANCE_PROFIT_ANALYSIS:    'deskmenu.finance.profit_analysis',

  // ── Vendors submenus ─────────────────────────────────────────────────────────
  VENDORS_ORDERS:      'deskmenu.vendors.orders',
  VENDORS_GIFT_ORDERS: 'deskmenu.vendors.gift_orders',

  // ── Reports menu & submenus ──────────────────────────────────────────────────
  REPORTS:                   'deskmenu.reports',
  REPORTS_OVERVIEW:          'deskmenu.reports.overview',
  REPORTS_GIFT_VOUCHER:      'deskmenu.reports.gift_voucher',
  REPORTS_BOOKING_SALES:     'deskmenu.reports.booking_sales',
  REPORTS_THERAPIST_SERVICE: 'deskmenu.reports.therapist_service',

  // ── Analytics menu & submenus ────────────────────────────────────────────────
  ANALYTICS:                 'deskmenu.analytics',
  ANALYTICS_CUSTOMERS:       'deskmenu.analytics.customers',
  ANALYTICS_SYNC:            'deskmenu.analytics.sync',

  // ── Therapist Commission permissions ─────────────────────────────────────────
  THERAPIST_COMMISSION_VIEW:   'deskmenu.therapist.commission.view',
  THERAPIST_COMMISSION_UPDATE: 'deskmenu.therapist.commission.update',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

// ─── User type constants ──────────────────────────────────────────────────────

/** User types that are allowed to log in to the desk portal */
export const ALLOWED_USER_TYPES = ['employee', 'staff', 'manager', 'admin', 'administrator', 'superuser', 'branch_manager'] as const;

/** User types considered "customer" — blocked from login */
export const CUSTOMER_USER_TYPES = ['customer', 'client', 'user'] as const;

/** Admin user types — bypass all permission checks */
export const ADMIN_USER_TYPES = ['admin', 'administrator', 'superuser'] as const;

export type AllowedUserType = (typeof ALLOWED_USER_TYPES)[number];

import { loadUser } from './api';

// ─── Role & Permission Types ──────────────────────────────────────────────────

export interface RoleInfoLike {
  role_id?: string | null;
  role_name?: string | null;
  role_description?: string | null;
  role_code?: string | null;
  is_superuser?: boolean;
  is_branch_manager?: boolean;
  is_therapists_manager?: boolean;
  is_therapist_role?: boolean;
  has_dual_role?: boolean;
  therapist_id?: string | null;
  branch_id?: string | null;
  branch_name?: string | null;
}

export interface UserLike {
  user_type?: string | null;
  role?: string | null;
  role_name?: string | null;
  role_title?: string | null;
  position?: string | null;
}

// ─── Permission helpers ───────────────────────────────────────────────────────

/**
 * Returns true if the user_type is an admin.
 * Admins have full access to everything without needing explicit permissions.
 * Recognised admin types: 'admin', 'administrator', 'superuser'.
 */
export function isAdmin(userType: string | undefined | null): boolean {
  if (!userType) return false;
  return ADMIN_USER_TYPES.includes(userType.toLowerCase() as typeof ADMIN_USER_TYPES[number]);
}

/**
 * Returns true if the user_type is a customer (blocked from login).
 */
export function isCustomerType(userType: string | undefined | null): boolean {
  if (!userType) return false;
  return CUSTOMER_USER_TYPES.includes(userType.toLowerCase() as typeof CUSTOMER_USER_TYPES[number]);
}

/**
 * Extracts and normalizes role candidate strings from roleInfo and user data.
 */
export function extractRoleCandidates(roleInfo?: RoleInfoLike | null, user?: UserLike | null): string[] {
  if (!roleInfo && !user && typeof window !== 'undefined') {
    try {
      const stored = loadUser() as (UserLike & { roleInfo?: RoleInfoLike }) | null;
      if (stored) {
        roleInfo = stored.roleInfo ?? null;
        user = stored;
      }
    } catch {
      // ignore
    }
  }

  const rawValues = [
    roleInfo?.role_name,
    roleInfo?.role_description,
    roleInfo?.role_code,
    user?.role,
    user?.role_name,
    user?.role_title,
    user?.position,
    user?.user_type,
  ];

  return rawValues
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim().toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' '));
}

/**
 * Checks whether the current user has the Administrator role.
 */
export function isAdministratorRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  if (roleInfo?.is_superuser === true) return true;
  if (isAdmin(user?.user_type)) return true;

  const candidates = extractRoleCandidates(roleInfo, user);
  const patterns = ['administrator', 'admin', 'superuser'];
  return candidates.some((c) =>
    patterns.some((p) => c === p || c.includes(p) || p.includes(c))
  );
}

/**
 * Checks whether the current user has the Spa Director role.
 */
export function isSpaDirectorRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  const candidates = extractRoleCandidates(roleInfo, user);
  const patterns = ['spa director', 'spadirector'];
  return candidates.some((c) =>
    patterns.some((p) => c === p || c.includes(p) || p.includes(c))
  );
}

/**
 * Checks whether the current user has the Finance Manager role.
 */
export function isFinanceManagerRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  const candidates = extractRoleCandidates(roleInfo, user);
  const patterns = ['finance manager', 'financemanager'];
  return candidates.some((c) =>
    patterns.some((p) => c === p || c.includes(p) || p.includes(c))
  );
}

/**
 * Checks whether the user is in one of the roles granted access to
 * the Refunds submenu under Bookings and all submenus under Finance:
 * - Administrator
 * - Spa Director
 * - Finance Manager
 */
export function isRefundsAndFinancePermittedRole(
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  return (
    isAdministratorRole(roleInfo, user) ||
    isSpaDirectorRole(roleInfo, user) ||
    isFinanceManagerRole(roleInfo, user)
  );
}

/**
 * Checks whether the current user has the Branch Manager role.
 */
export function isBranchManagerRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  if (roleInfo?.is_branch_manager === true) return true;
  const candidates = extractRoleCandidates(roleInfo, user);
  const patterns = ['branch manager', 'branchmanager', 'branch manger'];
  return candidates.some((c) => {
    const norm = c.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
    return patterns.some((p) => norm === p || norm.includes(p)) || (norm.includes('branch') && norm.includes('manage'));
  });
}

/**
 * Checks whether the current user has the Customer Support Manager role.
 */
export function isCustomerSupportManagerRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  const candidates = extractRoleCandidates(roleInfo, user);
  const patterns = ['customer support manager', 'customersupportmanager', 'customer suport manager', 'customersuportmanager', 'support manager', 'suport manager'];
  return candidates.some((c) => {
    const norm = c.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
    return patterns.some((p) => norm === p || norm.includes(p)) ||
      ((norm.includes('support') || norm.includes('suport')) && norm.includes('manage'));
  });
}

/**
 * Checks whether the current user has the Customer Support Agent role.
 * Handles both "Customer Support Agent" and "Customer Suport Agent".
 */
export function isCustomerSupportAgentRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  const candidates = extractRoleCandidates(roleInfo, user);
  const patterns = [
    'customer support agent',
    'customersupportagent',
    'customer suport agent',
    'customersuportagent',
    'support agent',
    'suport agent',
  ];
  return candidates.some((c) => {
    const norm = c.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
    return patterns.some((p) => norm === p || norm.includes(p)) ||
      ((norm.includes('support') || norm.includes('suport')) && norm.includes('agent'));
  });
}

/**
 * Checks whether the current user has the Call Center Agent role.
 */
export function isCallCenterAgentRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  const candidates = extractRoleCandidates(roleInfo, user);
  const patterns = ['call center', 'call_center', 'callcenter'];
  return candidates.some((c) => {
    const norm = c.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
    return patterns.some((p) => norm === p || norm.includes(p));
  });
}

/**
 * Checks whether the current user has the Therapists Manager role.
 */
export function isTherapistsManagerRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  if (roleInfo?.is_therapists_manager === true) return true;
  const candidates = extractRoleCandidates(roleInfo, user);
  const patterns = ['therapists manager', 'therapist manager', 'lead therapist', 'senior therapist'];
  return candidates.some((c) => {
    const norm = c.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
    return patterns.some((p) => norm === p || norm.includes(p));
  });
}

/**
 * Checks whether the current user has dual capabilities: both a practicing therapist AND a manager
 * (Branch Manager or Therapists Manager).
 */
export function isDualRoleTherapist(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  if (!roleInfo && !user) return false;
  const isTherapist = Boolean(
    roleInfo?.is_therapist_role === true ||
    roleInfo?.has_dual_role === true ||
    Boolean(roleInfo?.therapist_id) ||
    (user?.role && String(user.role).toLowerCase().includes('therapist'))
  );
  const isManager = Boolean(
    roleInfo?.is_superuser === true ||
    roleInfo?.is_branch_manager === true ||
    roleInfo?.is_therapists_manager === true ||
    isBranchManagerRole(roleInfo, user) ||
    isTherapistsManagerRole(roleInfo, user)
  );
  return isTherapist && isManager;
}

/**
 * Checks whether the current user is a Therapist — a restricted role that may only
 * use the /therapist page. Privileged roles (admin / spa director / branch manager /
 * therapists manager / finance) are never treated as restricted therapists.
 */
export function isTherapistRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  if (roleInfo?.is_superuser === true) return false;
  if (isAdmin(user?.user_type)) return false;
  // If the user has branch manager or therapists manager privileges, they have full manager access
  if (roleInfo?.is_branch_manager === true || roleInfo?.is_therapists_manager === true) return false;
  if (isBranchManagerRole(roleInfo, user) || isTherapistsManagerRole(roleInfo, user)) return false;
  if (roleInfo?.is_therapist_role === true) return true;
  const candidates = extractRoleCandidates(roleInfo, user);
  return candidates.some((c) => c.includes('therapist')) &&
    !isAdministratorRole(roleInfo, user) &&
    !isSpaDirectorRole(roleInfo, user) &&
    !isBranchManagerRole(roleInfo, user) &&
    !isTherapistsManagerRole(roleInfo, user) &&
    !isFinanceManagerRole(roleInfo, user);
}

/** Landing page for therapists. */
export const THERAPIST_HOME_ROUTE = '/therapist';

/** The only routes a therapist may open. */
export const THERAPIST_ALLOWED_ROUTES = [THERAPIST_HOME_ROUTE, '/login', '/no-permission'] as const;

/**
 * Checks whether the current user has the Receptionist role.
 */
export function isReceptionistRole(roleInfo?: RoleInfoLike | null, user?: UserLike | null): boolean {
  const candidates = extractRoleCandidates(roleInfo, user);
  const patterns = ['receptionist', 'reception', 'front desk', 'frontdesk'];
  return candidates.some((c) => {
    const norm = c.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
    return patterns.some((p) => norm === p || norm.includes(p));
  });
}

/**
 * Checks whether the employee has one of the roles that should only see
 * their assigned branch in the branch dropdown on Therapist Schedule and Room Schedule:
 * - Branch Manager
 * - Customer Support Manager
 * - Customer Support Agent (or Customer Suport Agent)
 *
 * Any employee assigned to a branch is restricted to that branch on Therapist
 * Schedule and Room Schedule (callers also require an assigned branch id).
 * Employees with no assigned branch are never restricted and see all branches.
 */
export function isBranchRestrictedScheduleRole(
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  void roleInfo;
  void user;
  return true;
}


/**
 * Checks whether the user is in one of the roles granted access to
 * Process Refund button:
 * - Administrator
 * - Spa Director
 * - Finance Manager
 * - Branch Manager
 * - Customer Support Manager
 */
export function isProcessRefundPermittedRole(
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  return (
    isRefundsAndFinancePermittedRole(roleInfo, user) ||
    isBranchManagerRole(roleInfo, user) ||
    isCustomerSupportManagerRole(roleInfo, user)
  );
}


export const DISCOUNT_PERMISSIONS = [
  PERMISSIONS.BOOKINGS_DISCOUNT,
  'bookings.discount',
  'bookings.apply_discount',
  'can_apply_discount',
  'discount',
] as const;

/**
 * Returns true if the user has permission to apply discounts to bookings.
 * - Admins, superusers, and Administrator roles always have permission.
 * - Otherwise checks if the user's permissions array contains any recognized discount permission.
 */
export function canApplyDiscount(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return DISCOUNT_PERMISSIONS.some((p) => permissions.includes(p));
}

export const VOUCHER_EDIT_PERMISSIONS = [
  'deskmenu.appointments.gift_voucher.edit',
  'appointments.gift_voucher.edit',
  'gift_voucher.edit',
  'vouchers.edit',
  'vouchers.update',
] as const;

export const VOUCHER_DELETE_PERMISSIONS = [
  'deskmenu.appointments.gift_voucher.delete',
  'appointments.gift_voucher.delete',
  'gift_voucher.delete',
  'vouchers.delete',
] as const;

export const VOUCHER_STATUS_PERMISSIONS = [
  'deskmenu.appointments.gift_voucher.update_status',
  'appointments.gift_voucher.update_status',
  'gift_voucher.update_status',
  'vouchers.update_status',
  'vouchers.status',
] as const;

export const VOUCHER_REPORT_PERMISSIONS = [
  'deskmenu.appointments.gift_voucher.report',
  'appointments.gift_voucher.report',
  'gift_voucher.report',
  'vouchers.report',
  'vouchers.export',
] as const;

export const VOUCHER_DISCOUNT_PERMISSIONS = [
  'deskmenu.appointments.gift_voucher.discount',
  'appointments.gift_voucher.discount',
  'gift_voucher.discount',
  'vouchers.discount',
  'vouchers.apply_discount',
] as const;

export function canEditGiftVoucher(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return VOUCHER_EDIT_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canDeleteGiftVoucher(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return VOUCHER_DELETE_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canUpdateVoucherStatus(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return VOUCHER_STATUS_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canGenerateVoucherReport(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return VOUCHER_REPORT_PERMISSIONS.some((p) => permissions.includes(p));
}

/**
 * Returns true if the user is allowed to view/apply discounts in Create Gift Voucher.
 * - Admins, superusers, and Administrator roles always have access (no permission check needed).
 * - Other users must explicitly hold `deskmenu.appointments.gift_voucher.discount`.
 */
export function canApplyVoucherDiscount(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return VOUCHER_DISCOUNT_PERMISSIONS.some((p) => permissions.includes(p));
}

export const THERAPIST_COMMISSION_VIEW_PERMISSIONS = [
  'deskmenu.therapist.commission.view',
  'deskmenu.therapist.commission.update',
  'therapist.commission.view',
  'therapist.commission.update',
] as const;

export const THERAPIST_COMMISSION_UPDATE_PERMISSIONS = [
  'deskmenu.therapist.commission.update',
  'therapist.commission.update',
] as const;

export function canViewTherapistCommission(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return THERAPIST_COMMISSION_VIEW_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canUpdateTherapistCommission(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return THERAPIST_COMMISSION_UPDATE_PERMISSIONS.some((p) => permissions.includes(p));
}

export const CUSTOMER_EDIT_PERMISSIONS = [
  'deskmenu.ushspa.customers.edit',
  'ushspa.customers.edit',
  'customers.edit',
  'customers.update',
] as const;

export const EMPLOYEE_EDIT_PERMISSIONS = [
  'deskmenu.ushspa.employees.edit',
  'ushspa.employees.edit',
  'employees.edit',
  'employees.update',
] as const;

export const CUSTOMER_DELETE_PERMISSIONS = [
  'deskmenu.ushspa.customers.delete',
  'ushspa.customers.delete',
  'customers.delete',
] as const;

export const CUSTOMER_STATUS_PERMISSIONS = [
  'deskmenu.ushspa.customers.update_status',
  'ushspa.customers.update_status',
  'customers.update_status',
  'customers.status',
] as const;

export const CUSTOMER_SEND_MESSAGE_PERMISSIONS = [
  'deskmenu.ushspa.customers.send_message',
  'ushspa.customers.send_message',
  'customers.send_message',
  'customers.message',
] as const;

export const CUSTOMER_DOWNLOAD_CSV_PERMISSIONS = [
  'deskmenu.ushspa.customers.download_csv',
  'ushspa.customers.download_csv',
  'customers.download_csv',
  'customers.export',
] as const;

export function canEditCustomer(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return CUSTOMER_EDIT_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canEditEmployee(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return EMPLOYEE_EDIT_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canDeleteCustomer(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return CUSTOMER_DELETE_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canUpdateCustomerStatus(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return CUSTOMER_STATUS_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canSendCustomerMessage(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return CUSTOMER_SEND_MESSAGE_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canDownloadCustomerCsv(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  return CUSTOMER_DOWNLOAD_CSV_PERMISSIONS.some((p) => permissions.includes(p));
}

// ─── Booking Action Button Permissions ────────────────────────────────────────

export const BOOKING_RESCHEDULE_PERMISSIONS = [
  'deskmenu.bookings.reschedule',
  'bookings.reschedule',
  'deskmenu.appointments.reschedule',
  'appointments.reschedule',
  'reschedule',
  'deskmenu.bookings.booking_list',
  'deskmenu.bookings',
] as const;

export const BOOKING_CANCEL_PERMISSIONS = [
  'deskmenu.bookings.cancel',
  'bookings.cancel',
  'deskmenu.appointments.cancel',
  'appointments.cancel',
  'cancel',
  'deskmenu.bookings.refunds',
  'deskmenu.bookings.booking_list',
  'deskmenu.bookings',
] as const;

export const BOOKING_PAYMENT_PERMISSIONS = [
  'deskmenu.bookings.payments',
  'deskmenu.bookings.make_payment',
  'bookings.payments',
  'bookings.make_payment',
  'make_payment',
  'deskmenu.finance.invoices_and_bills',
  'deskmenu.bookings',
] as const;

export const BOOKING_ADVANCE_STATUS_PERMISSIONS = [
  'deskmenu.bookings.advance_status',
  'bookings.advance_status',
  'bookings.update_status',
  'bookings.status',
  'bookings.complete',
  'deskmenu.bookings.booking_list',
  'deskmenu.bookings',
  'deskmenu.appointments.therapist_schedule',
  'deskmenu.appointments.branch_appointments',
] as const;

export const BOOKING_NO_SHOW_PERMISSIONS = [
  'deskmenu.bookings.no_show',
  'bookings.no_show',
  'no_show',
  'deskmenu.bookings.booking_list',
  'deskmenu.bookings',
  'deskmenu.appointments.branch_appointments',
  'deskmenu.appointments.therapist_schedule',
] as const;

export const BOOKING_PRINT_RECEIPT_PERMISSIONS = [
  'deskmenu.bookings.print_receipt',
  'bookings.print_receipt',
  'print_receipt',
  'deskmenu.bookings.payments',
  'deskmenu.bookings.booking_list',
  'deskmenu.bookings',
] as const;

export function canRescheduleBooking(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  if (isSpaDirectorRole(roleInfo, user)) return true;
  if (isBranchManagerRole(roleInfo, user)) return true;
  if (isCallCenterAgentRole(roleInfo, user)) return true;
  if (isReceptionistRole(roleInfo, user)) return true;
  return BOOKING_RESCHEDULE_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canCancelBooking(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  if (isRefundsAndFinancePermittedRole(roleInfo, user)) return true;
  if (isBranchManagerRole(roleInfo, user)) return true;
  if (isCallCenterAgentRole(roleInfo, user)) return true;
  if (isReceptionistRole(roleInfo, user)) return true;
  return BOOKING_CANCEL_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canMakePayment(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  if (isRefundsAndFinancePermittedRole(roleInfo, user)) return true;
  if (isBranchManagerRole(roleInfo, user)) return true;
  if (isCallCenterAgentRole(roleInfo, user)) return true;
  if (isReceptionistRole(roleInfo, user)) return true;
  return BOOKING_PAYMENT_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canAdvanceBookingStatus(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  if (isSpaDirectorRole(roleInfo, user)) return true;
  if (isBranchManagerRole(roleInfo, user)) return true;
  if (isReceptionistRole(roleInfo, user)) return true;
  return BOOKING_ADVANCE_STATUS_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canMarkNoShowBooking(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  if (isSpaDirectorRole(roleInfo, user)) return true;
  if (isBranchManagerRole(roleInfo, user)) return true;
  if (isReceptionistRole(roleInfo, user)) return true;
  return BOOKING_NO_SHOW_PERMISSIONS.some((p) => permissions.includes(p));
}

export function canPrintReceipt(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (roleInfo?.is_superuser === true) return true;
  if (isRefundsAndFinancePermittedRole(roleInfo, user)) return true;
  if (isBranchManagerRole(roleInfo, user)) return true;
  if (isCallCenterAgentRole(roleInfo, user)) return true;
  if (isReceptionistRole(roleInfo, user)) return true;
  return BOOKING_PRINT_RECEIPT_PERMISSIONS.some((p) => permissions.includes(p));
}

/**
 * Checks whether a given permission corresponds to the Refunds submenu
 * or any Finance menu / submenu.
 */
export function isRefundsOrFinancePermission(permission: string): boolean {
  return (
    permission === PERMISSIONS.BOOKINGS_REFUNDS ||
    permission === PERMISSIONS.BOOKINGS ||
    permission === PERMISSIONS.FINANCE ||
    permission.startsWith('deskmenu.finance')
  );
}

/**
 * Check whether a user has a given permission.
 * - Admins and Administrator roles always return true.
 * - Spa Director and Finance Manager have automatic access to Refunds and Finance menus.
 * - Other employees must have the permission string in their permissions array.
 */
export function hasPermission(
  userType: string | undefined | null,
  permissions: string[],
  permission: string,
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (isRefundsAndFinancePermittedRole(roleInfo, user) && isRefundsOrFinancePermission(permission)) {
    return true;
  }
  if (permission === PERMISSIONS.USHSPA_COURSES) {
    if (isSpaDirectorRole(roleInfo, user) || isBranchManagerRole(roleInfo, user)) return true;
    return (
      permissions.includes(PERMISSIONS.USHSPA_COURSES) ||
      permissions.includes('courses.list') ||
      permissions.includes('courses.view') ||
      permissions.includes(PERMISSIONS.USHSPA_SERVICES)
    );
  }
  if (permission === PERMISSIONS.USHSPA_COURSES_EDIT) {
    if (isSpaDirectorRole(roleInfo, user) || isBranchManagerRole(roleInfo, user)) return true;
    return (
      permissions.includes(PERMISSIONS.USHSPA_COURSES_EDIT) ||
      permissions.includes('courses.create') ||
      permissions.includes('courses.update') ||
      permissions.includes(PERMISSIONS.USHSPA_SERVICES)
    );
  }
  if (permission === PERMISSIONS.BOOKINGS_COURSE_SUBSCRIPTIONS) {
    if (
      isSpaDirectorRole(roleInfo, user) ||
      isBranchManagerRole(roleInfo, user) ||
      isReceptionistRole(roleInfo, user) ||
      isCallCenterAgentRole(roleInfo, user)
    ) {
      return true;
    }
    return (
      permissions.includes(PERMISSIONS.BOOKINGS_COURSE_SUBSCRIPTIONS) ||
      permissions.includes('course_subscriptions.view') ||
      permissions.includes('course_subscriptions.sell') ||
      permissions.includes('course_subscriptions.redeem') ||
      permissions.includes(PERMISSIONS.BOOKINGS_BOOKING_LIST) ||
      permissions.includes(PERMISSIONS.APPOINTMENTS_GIFT_VOUCHER)
    );
  }
  // Reports menu & submenus: strictly admin (handled above) or explicit Reports permission
  if (
    permission === PERMISSIONS.REPORTS ||
    permission === PERMISSIONS.REPORTS_OVERVIEW ||
    permission === PERMISSIONS.REPORTS_GIFT_VOUCHER ||
    permission === PERMISSIONS.REPORTS_BOOKING_SALES ||
    permission === PERMISSIONS.REPORTS_THERAPIST_SERVICE
  ) {
    return (
      permissions.includes(permission) ||
      permissions.includes(PERMISSIONS.REPORTS)
    );
  }
  // Analytics menu & submenus: strictly admin (handled above) or explicit Analytics permission
  if (
    permission === PERMISSIONS.ANALYTICS ||
    permission === PERMISSIONS.ANALYTICS_CUSTOMERS
  ) {
    return (
      permissions.includes(permission) ||
      permissions.includes(PERMISSIONS.ANALYTICS)
    );
  }
  return permissions.includes(permission);
}

/**
 * Check whether the employee has at least one permission assigned.
 * Admins, superusers, and privileged roles always return true.
 */
export function hasAnyPermission(
  userType: string | undefined | null,
  permissions: string[],
  roleInfo?: RoleInfoLike | null,
  user?: UserLike | null,
): boolean {
  if (isAdmin(userType)) return true;
  if (isAdministratorRole(roleInfo, user)) return true;
  if (isRefundsAndFinancePermittedRole(roleInfo, user)) return true;
  return permissions.length > 0;
}

export {
  canCancelBookingAnytime,
  checkBookingCancellationEligibility,
  getBookingAppointmentDateTime,
  MIN_HOURS_BEFORE_CANCELLATION,
} from './cancellation-policy';

