'use client';

import { useEffect, useRef } from 'react';
import { Provider } from 'react-redux';
import { usePathname, useRouter } from 'next/navigation';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { store } from '@/store';
import { initAuthFromStorage, logout, setToken } from '@/store/slices/authSlice';
import { getSessionRemainingMs, clearToken } from '@/lib/api';
import { applyBranchScope } from '@/lib/branchScope';
import {
  THERAPIST_ALLOWED_ROUTES,
  THERAPIST_HOME_ROUTE,
  hasAnyPermission,
  isAdmin,
  isAdministratorRole,
  isRefundsAndFinancePermittedRole,
  isTherapistRole,
  type RoleInfoLike,
} from '@/lib/permissions';

// ── Ensure all client-side fetch requests send Accept-Language header ────────
if (typeof window !== 'undefined') {
  const win = window as unknown as { __ush_fetch_patched_v2?: boolean };
  if (!win.__ush_fetch_patched_v2) {
    win.__ush_fetch_patched_v2 = true;
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const stored = localStorage.getItem('ush_locale');
      const currentLocale = stored === 'ar' ? 'ar' : 'en';
      const headers = new Headers(init.headers || {});
      if (!headers.has('Accept-Language') || !headers.get('Accept-Language')) {
        headers.set('Accept-Language', currentLocale);
      }
      return nativeFetch(applyBranchScope(input, init), { ...init, headers });
    };
  }
}

// ─── Public routes (no auth required) ───────────────────────────────────────
const PUBLIC_ROUTES = ['/login'];

/**
 * Routes accessible to authenticated users that don't require permissions.
 * e.g. the no-permission landing page itself.
 */
const NO_PERM_ROUTES = ['/no-permission'];

// ─── Theme / locale sync ─────────────────────────────────────────────────────
function DirSync() {
  const locale = useAppSelector((s) => s.ui.locale);
  const theme  = useAppSelector((s) => s.ui.theme);

  useEffect(() => {
    const html = document.documentElement;
    html.lang = locale;
    html.dir  = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'dark') html.classList.add('dark');
    else html.classList.remove('dark');
  }, [theme]);

  return null;
}

// ─── Auth guard ───────────────────────────────────────────────────────────────
function AuthGuard({ children }: { children: React.ReactNode }) {
  const dispatch     = useAppDispatch();
  const router       = useRouter();
  const pathname     = usePathname();
  const { user, initialized, roleInfo: roleInfoSel } = useAppSelector((s) => s.auth);

  // Ref to hold the auto-expire timer so we can clear it on unmount/re-check
  const expireTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // On first mount: hydrate auth state from localStorage
  useEffect(() => {
    dispatch(initAuthFromStorage());
  }, [dispatch]);

  // Listen for silent token-refresh and session-expired events from authedFetch
  useEffect(() => {
    const onRefreshed = (e: Event) => {
      const token = (e as CustomEvent<{ token: string }>).detail?.token;
      if (token) dispatch(setToken(token));
    };
    const onExpired = () => {
      clearToken();
      dispatch(logout());
      router.replace('/login?expired=1');
    };

    window.addEventListener('ush:token-refreshed', onRefreshed);
    window.addEventListener('ush:session-expired', onExpired);
    return () => {
      window.removeEventListener('ush:token-refreshed', onRefreshed);
      window.removeEventListener('ush:session-expired', onExpired);
    };
  }, [dispatch, router]);

  // After initialization, redirect based on auth state
  useEffect(() => {
    if (!initialized) return;

    const isPublic   = PUBLIC_ROUTES.some((r) => pathname.startsWith(r));
    const isNoPermPage = NO_PERM_ROUTES.some((r) => pathname.startsWith(r));

    // Therapists: confine to /therapist (login → /therapist, everything else → /therapist).
    if (user) {
      const rInfo = (store.getState().auth as { roleInfo: RoleInfoLike | null }).roleInfo;
      if (isTherapistRole(rInfo, user)) {
        const allowed = THERAPIST_ALLOWED_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
        if (!allowed || isPublic) router.replace(THERAPIST_HOME_ROUTE);
        return;
      }
    }

    if (!user && !isPublic) {
      router.replace('/login');
    } else if (user && isPublic) {
      router.replace('/');
    } else if (user && !isNoPermPage) {
      // If user is logged in but has NO permissions (and is not an admin/superuser/privileged role),
      // redirect to the no-permission page
      const authState = store.getState().auth as {
        permissions: string[];
        roleInfo: { is_superuser?: boolean; role_name?: string | null } | null;
      };
      const userPerms  = authState.permissions;
      const roleInfo   = authState.roleInfo;
      const isSuperuser = roleInfo?.is_superuser === true;
      const isAdminAccess = isAdmin(user.user_type) || isSuperuser || isAdministratorRole(roleInfo, user);
      const isPrivileged = isRefundsAndFinancePermittedRole(roleInfo, user);

      if (!isAdminAccess && !isPrivileged && !hasAnyPermission(user.user_type, userPerms, roleInfo, user)) {
        router.replace('/no-permission');
      }
    }
  }, [initialized, user, roleInfoSel, pathname, router]);

  // ── Session expiry: check on every route change and set a precise timer ──
  useEffect(() => {
    // Clear any existing expire timer
    if (expireTimerRef.current) {
      clearTimeout(expireTimerRef.current);
      expireTimerRef.current = null;
    }

    if (!user) return; // not logged in, nothing to expire

    const remaining = getSessionRemainingMs();

    if (remaining <= 0) {
      // Already expired — clean up storage then log out
      clearToken();
      dispatch(logout());
      router.replace('/login');
      return;
    }

    // Schedule precise auto-logout at the exact moment the 12-hour window closes
    expireTimerRef.current = setTimeout(() => {
      clearToken(); // clean up storage before Redux logout
      dispatch(logout());
      router.replace('/login');
    }, remaining);

    return () => {
      if (expireTimerRef.current) clearTimeout(expireTimerRef.current);
    };
  // Re-run whenever the user or pathname changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, pathname]);

  // Therapists are confined to their own page: never render any other route for them.
  const therapistBlocked =
    !!user &&
    isTherapistRole(roleInfoSel, user) &&
    !THERAPIST_ALLOWED_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));

  // While hydrating, show nothing (prevents flash)
  if (!initialized || therapistBlocked) {
    return (
      <div
        suppressHydrationWarning
        className="min-h-screen flex items-center justify-center bg-background"
      >
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return <>{children}</>;
}

// ─── Providers ────────────────────────────────────────────────────────────────
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <DirSync />
      <AuthGuard>{children}</AuthGuard>
    </Provider>
  );
}
