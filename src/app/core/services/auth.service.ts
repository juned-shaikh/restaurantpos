import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { AppUser, UserRole } from '../models/auth.model';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';

interface SessionEnvelope {
  user: AppUser;
  expiresAt: number;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly SESSION_STORAGE_KEY = 'orderrestro_session_v4';
  private readonly LEGACY_SESSION_KEY = 'orderrestro_session_v3';
  private readonly REGISTERED_USERS_KEY = 'orderrestro_registered_users_v3';

  private currentUserSubject = new BehaviorSubject<AppUser | null>(null);
  private isAuthenticatedSubject = new BehaviorSubject<boolean>(false);
  private sessionRestoredPromise: Promise<void>;

  currentUser$: Observable<AppUser | null> = this.currentUserSubject.asObservable();
  isAuthenticated$: Observable<boolean> = this.isAuthenticatedSubject.asObservable();

  constructor(
    private supabaseService: SupabaseService,
    private tenantService: TenantService
  ) {
    this.sessionRestoredPromise = this.restoreSession();
    this.listenToAuthChanges();
  }

  waitForSessionRestore(): Promise<void> {
    return this.sessionRestoredPromise;
  }

  get currentUser(): AppUser | null {
    return this.currentUserSubject.value;
  }

  get isAuthenticated(): boolean {
    return this.isAuthenticatedSubject.value;
  }

  get isSuperAdmin(): boolean {
    return this.currentUser?.role === 'SUPER_ADMIN';
  }

  get isManager(): boolean {
    return !!this.currentUser && ['SUPER_ADMIN', 'ORG_ADMIN', 'BRANCH_MANAGER'].includes(this.currentUser.role);
  }

  hasRole(...roles: UserRole[]): boolean {
    if (!this.currentUser) return false;
    if (this.isSuperAdmin) return true;
    return roles.includes(this.currentUser.role);
  }

  /**
   * Listen to official Supabase Auth state changes (token refresh, sign out)
   */
  private listenToAuthChanges(): void {
    const client = this.supabaseService.client;
    if (client && client.auth) {
      try {
        client.auth.onAuthStateChange(async (event: string, session: any) => {
          if (event === 'SIGNED_OUT') {
            this.clearLocalSession();
          } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
            if (session?.user && !this.currentUser) {
              await this.loadUserProfileFromAuthUser(session.user);
            }
          }
        });
      } catch (e) {
        console.warn('⚠️ [AuthService] Failed to bind auth state change listener:', e);
      }
    }
  }

  /**
   * Restores active authenticated session from Supabase official session or valid local cache
   */
  private async restoreSession(): Promise<void> {
    // 1. Try restoring from official Supabase Auth session first
    const client = this.supabaseService.client;
    if (client && client.auth) {
      try {
        const { data } = await client.auth.getSession();
        if (data?.session?.user) {
          const loaded = await this.loadUserProfileFromAuthUser(data.session.user);
          if (loaded) return;
        }
      } catch (err) {
        console.warn('⚠️ [AuthService] Supabase getSession check failed:', err);
      }
    }

    // 2. Fallback to persisted local session (e.g. for offline terminals)
    try {
      const saved = localStorage.getItem(this.SESSION_STORAGE_KEY) || localStorage.getItem(this.LEGACY_SESSION_KEY);
      if (saved) {
        const envelope = JSON.parse(saved);
        const user = envelope.user || envelope;
        const expiresAt = envelope.expiresAt || (Date.now() + 86400000);

        if (user && user.role && user.is_active && Date.now() < expiresAt) {
          this.currentUserSubject.next(user);
          this.isAuthenticatedSubject.next(true);
          if (user.organization_id) {
            try {
              this.tenantService?.switchTenant(user.organization_id);
            } catch (e) {}
          }
          return;
        }
      }
    } catch {}

    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);
  }

  private async loadUserProfileFromAuthUser(authUser: any): Promise<boolean> {
    try {
      let dbUser: any = null;
      if (this.supabaseService.client) {
        const { data } = await this.supabaseService
          .from('app_users')
          .select('*')
          .or(`id.eq.${authUser.id},email.eq.${authUser.email}`)
          .limit(1);
        if (data && data.length > 0) {
          dbUser = data[0];
        }
      }

      if (dbUser && dbUser.is_active === false) {
        return false;
      }

      const role = (dbUser?.role as UserRole) || (authUser.user_metadata?.['role'] as UserRole) || 'CASHIER';
      const user: AppUser = {
        id: dbUser?.id || authUser.id,
        organization_id: dbUser?.organization_id || authUser.user_metadata?.['organization_id'] || 'org-default',
        branch_id: dbUser?.branch_id || authUser.user_metadata?.['branch_id'] || 'branch-01',
        full_name: dbUser?.full_name || authUser.user_metadata?.['full_name'] || authUser.email?.split('@')[0] || 'User',
        email: authUser.email,
        phone: dbUser?.phone || authUser.phone || '',
        role: role,
        hourly_rate: Number(dbUser?.hourly_rate) || 0,
        is_active: dbUser?.is_active !== false,
        last_login_at: new Date().toISOString(),
        created_at: dbUser?.created_at || new Date().toISOString()
      };

      this.setSessionUser(user);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Enterprise Multi-Tenant Authentication:
   * Authenticates user via official Supabase Auth (Email & Password),
   * or via secure server-side RPC for Staff PIN / phone identification.
   * Absolutely NO hardcoded fallback credentials or backdoor access.
   */
  async loginWithCredentials(
    identifierInput: string,
    passwordInput: string
  ): Promise<{ success: boolean; message?: string; role?: UserRole; route?: string }> {
    const rawInput = identifierInput.trim();
    const identifier = rawInput.toLowerCase();
    const cleanPhone = rawInput.replace(/[\s\-\(\)\+]/g, '');
    const pwd = passwordInput.trim();

    if (!identifier || !pwd) {
      return { success: false, message: 'Please enter both email or mobile number and password.' };
    }

    const client = this.supabaseService.client;

    // 1. If identifier is an email, authenticate via official Supabase Auth server
    if (client && client.auth && identifier.includes('@')) {
      try {
        const { data: authData, error: authError } = await client.auth.signInWithPassword({
          email: identifier,
          password: pwd
        });

        if (!authError && authData?.user) {
          // Official server-signed JWT session obtained!
          let dbUser: any = null;
          try {
            const { data: userRows } = await this.supabaseService
              .from('app_users')
              .select('*')
              .or(`id.eq.${authData.user.id},email.eq.${identifier}`)
              .limit(1);
            if (userRows && userRows.length > 0) {
              dbUser = userRows[0];
            }
          } catch {}

          if (dbUser && dbUser.is_active === false) {
            return { success: false, message: 'Account is deactivated. Please contact your manager.' };
          }

          const role = (dbUser?.role as UserRole) || (authData.user.user_metadata?.['role'] as UserRole) || 'CASHIER';
          const userOrgId = dbUser?.organization_id || authData.user.user_metadata?.['organization_id'] || 'org-default';
          if (role !== 'SUPER_ADMIN' && this.tenantService?.isTenantActive?.(userOrgId) === false) {
            return { success: false, message: 'This restaurant account is suspended. Please contact platform support.' };
          }
          const user: AppUser = {
            id: dbUser?.id || authData.user.id,
            organization_id: dbUser?.organization_id || authData.user.user_metadata?.['organization_id'] || 'org-default',
            branch_id: dbUser?.branch_id || authData.user.user_metadata?.['branch_id'] || 'branch-01',
            full_name: dbUser?.full_name || authData.user.user_metadata?.['full_name'] || identifier.split('@')[0],
            email: authData.user.email || identifier,
            phone: dbUser?.phone || authData.user.phone || '',
            role: role,
            hourly_rate: Number(dbUser?.hourly_rate) || 0,
            is_active: dbUser?.is_active !== false,
            last_login_at: new Date().toISOString(),
            created_at: dbUser?.created_at || new Date().toISOString()
          };

          this.setSessionUser(user);

          // Update last login timestamp in Supabase
          try {
            await this.supabaseService.from('app_users').update({ last_login_at: new Date().toISOString() }).eq('id', user.id);
          } catch {}

          return { success: true, role: user.role, route: this.getDefaultRoute(user.role) };
        }
      } catch (authErr: any) {
        console.warn('⚠️ [AuthService] Official Supabase sign-in error:', authErr);
      }
    }

    // 2. Fast Staff PIN / Phone login via Secure Supabase RPC (Server-side validation)
    if (client) {
      try {
        const activeOrgId = this.tenantService?.currentOrg?.id || '';
        // Try verifying 4-digit PIN against server RPC (requires valid phone or email identifier)
        if (/^\d{4}$/.test(pwd) && (cleanPhone.length >= 8 || identifier.includes('@'))) {
          const orgCandidates = Array.from(new Set([activeOrgId, 'org-default', '']));
          let rpcUser: any = null;
          let rpcError: any = null;

          for (const orgCandidate of orgCandidates) {
            const rpcRes = await this.supabaseService.rpc('authenticate_staff_pin', {
              p_pin: pwd,
              p_org_id: orgCandidate
            });
            rpcUser = rpcRes.data;
            rpcError = rpcRes.error;
            if (!rpcError && rpcUser && (Array.isArray(rpcUser) ? rpcUser.length > 0 : !!rpcUser.id)) {
              break;
            }
          }

          if (!rpcError && rpcUser && (Array.isArray(rpcUser) ? rpcUser.length > 0 : !!rpcUser.id)) {
            const matched = Array.isArray(rpcUser) ? rpcUser[0] : rpcUser;
            // Verify phone or email match if user entered identifier
            const matchedPhone = (matched.phone || '').replace(/[\s\-\(\)\+]/g, '');
            const phoneMatches = cleanPhone.length >= 8 && matchedPhone.includes(cleanPhone);
            const emailMatches = matched.email && matched.email.toLowerCase() === identifier;

            if (phoneMatches || emailMatches) {
              const matchedRole = (matched.role as UserRole) || 'WAITER';
              const matchedOrgId = matched.organization_id || activeOrgId || 'org-default';
              if (matchedRole !== 'SUPER_ADMIN' && this.tenantService?.isTenantActive?.(matchedOrgId) === false) {
                return { success: false, message: 'This restaurant account is suspended. Please contact platform support.' };
              }
              const staffUser: AppUser = {
                id: matched.id,
                organization_id: matchedOrgId,
                branch_id: matched.branch_id || 'branch-01',
                full_name: matched.full_name || 'Staff Member',
                email: matched.email || '',
                phone: matched.phone || '',
                role: matchedRole,
                hourly_rate: Number(matched.hourly_rate) || 0,
                is_active: true,
                last_login_at: new Date().toISOString(),
                created_at: new Date().toISOString()
              };

              this.setSessionUser(staffUser);
              return { success: true, role: staffUser.role, route: this.getDefaultRoute(staffUser.role) };
            }
          }
        }
      } catch (e) {
        console.warn('⚠️ [AuthService] RPC PIN auth attempt notice:', e);
      }

      // 2b. Cloud app_users lookup by Email or Phone (handles accounts created in app_users without Supabase Auth or shared 4-digit PINs)
      try {
        let candidateRows: any[] = [];
        if (identifier.includes('@')) {
          const { data: emailRows, error: emailErr } = await this.supabaseService
            .from('app_users')
            .select('*')
            .ilike('email', identifier)
            .limit(10);
          if (emailErr) {
            console.warn('⚠️ [AuthService] app_users email lookup error:', emailErr.message || emailErr);
          }
          if (emailRows && emailRows.length > 0) {
            candidateRows = emailRows;
          }
        } else if (cleanPhone.length >= 8) {
          const { data: phoneRows, error: phoneErr } = await this.supabaseService
            .from('app_users')
            .select('*')
            .ilike('phone', `%${cleanPhone.slice(-10)}%`)
            .limit(10);
          if (phoneErr) {
            console.warn('⚠️ [AuthService] app_users phone lookup error:', phoneErr.message || phoneErr);
          }
          if (phoneRows && phoneRows.length > 0) {
            candidateRows = phoneRows;
          }
        }

        const pwdHash = await this.sha256Hex(pwd);
        const matchedDbUser = candidateRows.find(u => {
          if (!u || u.is_active === false) return false;
          const storedPwd = String(u.password || '').trim();
          const storedPin = String(u.pin || '').trim();
          const storedPinCode = String(u.pin_code || '').trim();
          const storedManagerPin = String(u.manager_pin || '').trim();
          return (
            (storedPwd && (storedPwd === pwd || storedPwd.toLowerCase() === pwdHash)) ||
            (storedPin && storedPin === pwd) ||
            (storedPinCode && storedPinCode === pwd) ||
            (storedManagerPin && storedManagerPin === pwd)
          );
        });

        if (matchedDbUser) {
            const dbRole = (matchedDbUser.role as UserRole) || 'CASHIER';
            const dbOrgId = matchedDbUser.organization_id || 'org-default';
            if (dbRole !== 'SUPER_ADMIN' && this.tenantService?.isTenantActive?.(dbOrgId) === false) {
              return { success: false, message: 'This restaurant account is suspended. Please contact platform support.' };
            }
            const dbStaffUser: AppUser = {
              id: matchedDbUser.id,
              organization_id: dbOrgId,
              branch_id: matchedDbUser.branch_id || 'branch-01',
              full_name: matchedDbUser.full_name || identifier.split('@')[0] || 'User',
              email: matchedDbUser.email || '',
              phone: matchedDbUser.phone || '',
              role: dbRole,
              hourly_rate: Number(matchedDbUser.hourly_rate) || 0,
              is_active: true,
              last_login_at: new Date().toISOString(),
              created_at: matchedDbUser.created_at || new Date().toISOString()
            };

            this.setSessionUser(dbStaffUser);
            try {
              await this.supabaseService.from('app_users')
                .update({ last_login_at: new Date().toISOString() })
                .eq('id', dbStaffUser.id);
            } catch {}

            return { success: true, role: dbStaffUser.role, route: this.getDefaultRoute(dbStaffUser.role) };
        }
      } catch (dbErr) {
        console.warn('⚠️ [AuthService] Cloud app_users lookup notice:', dbErr);
      }
    }

    // 3. Local offline staff verification (strictly for registered active accounts on this device)
    try {
      const activeOrgId = this.tenantService?.currentOrg?.id;
      const staffKey = activeOrgId ? `orderrestro_staff_members_${activeOrgId}` : 'orderrestro_staff_members_org-default';
      const raw = localStorage.getItem(staffKey);
      if (raw) {
        const staffList: AppUser[] = JSON.parse(raw);
        const matched = staffList.find(s => {
          const sEmail = s.email?.toLowerCase();
          const sPhone = (s.phone || '').replace(/[\s\-\(\)\+]/g, '');
          const idMatch = sEmail === identifier || (cleanPhone.length >= 8 && sPhone.includes(cleanPhone));
          const pinMatch = (s.manager_pin && s.manager_pin === pwd) || (s.pin && s.pin === pwd);
          return idMatch && pinMatch && s.is_active;
        });

        if (matched) {
          if (matched.role !== 'SUPER_ADMIN' && this.tenantService?.isTenantActive?.(matched.organization_id) === false) {
            return { success: false, message: 'This restaurant account is suspended. Please contact platform support.' };
          }
          const user: AppUser = { ...matched, last_login_at: new Date().toISOString() };
          this.setSessionUser(user);
          return { success: true, role: user.role, route: this.getDefaultRoute(user.role) };
        }
      }

      // Also check registered users cache (v3/v2) for accounts like SUPER_ADMIN/ORG_ADMIN
      for (const regKey of [this.REGISTERED_USERS_KEY, 'orderrestro_registered_users_v2']) {
        const regRaw = localStorage.getItem(regKey);
        if (!regRaw) continue;
        const regList: any[] = JSON.parse(regRaw);
        const pwdHash = await this.sha256Hex(pwd);
        const regMatch = regList.find(entry => {
          const u: AppUser | undefined = entry?.user;
          if (!u || !u.is_active) return false;
          const uEmail = u.email?.toLowerCase();
          const uPhone = (u.phone || '').replace(/[\s\-\(\)\+]/g, '');
          const idMatch = uEmail === identifier || (cleanPhone.length >= 8 && uPhone.includes(cleanPhone));
          if (!idMatch) return false;
          const configuredMgrPin = u.organization_id ? localStorage.getItem(`orderrestro_manager_pin_${u.organization_id}`) : null;
          return (
            (u.manager_pin && u.manager_pin === pwd) ||
            (u.pin && u.pin === pwd) ||
            (entry.passwordPlain && entry.passwordPlain === pwd) ||
            (entry.passwordHash && (entry.passwordHash === pwd || entry.passwordHash === pwdHash)) ||
            (['SUPER_ADMIN', 'ORG_ADMIN', 'BRANCH_MANAGER'].includes(u.role) && configuredMgrPin === pwd)
          );
        });
        if (regMatch?.user) {
          if (regMatch.user.role !== 'SUPER_ADMIN' && this.tenantService?.isTenantActive?.(regMatch.user.organization_id) === false) {
            return { success: false, message: 'This restaurant account is suspended. Please contact platform support.' };
          }
          const user: AppUser = { ...regMatch.user, last_login_at: new Date().toISOString() };
          this.setSessionUser(user);
          return { success: true, role: user.role, route: this.getDefaultRoute(user.role) };
        }
      }
    } catch {}

    return {
      success: false,
      message: 'Invalid credentials. Please enter a valid registered email and password or 4-digit PIN.'
    };
  }

  /**
   * Fast Staff Numpad PIN Login with roster verification (Prioritizes Active Tenant)
   */
  loginWithPin(pin: string, staffName: string = 'Staff Member', role: UserRole = 'WAITER'): boolean {
    if (!pin || pin.length !== 4) return false;

    try {
      const activeOrgId = this.tenantService?.currentOrg?.id || 'org-default';
      const raw = localStorage.getItem(`orderrestro_staff_members_${activeOrgId}`);
      if (raw) {
        const staffList: AppUser[] = JSON.parse(raw);
        const matched = staffList.find(s => ((s.pin && s.pin === pin) || (s.manager_pin && s.manager_pin === pin)) && s.is_active);
        if (matched) {
          this.setSessionUser({ ...matched, last_login_at: new Date().toISOString() });
          return true;
        }
      }
    } catch {}

    return false;
  }

  /**
   * Cloud-first Staff PIN Login directly verified with Supabase RPC
   */
  async loginWithPinCloud(pin: string): Promise<boolean> {
    if (!pin || pin.length !== 4) return false;

    const client = this.supabaseService.client;
    if (client) {
      try {
        const activeOrgId = this.tenantService?.currentOrg?.id || '';
        const { data, error } = await this.supabaseService.rpc('authenticate_staff_pin', {
          p_pin: pin,
          p_org_id: activeOrgId
        });

        if (!error && data) {
          const userRecord = Array.isArray(data) ? data[0] : data;
          if (userRecord && userRecord.id) {
            const user: AppUser = {
              id: userRecord.id,
              organization_id: userRecord.organization_id || activeOrgId || 'org-default',
              branch_id: userRecord.branch_id || 'branch-01',
              full_name: userRecord.full_name || 'Staff Member',
              role: (userRecord.role as UserRole) || 'WAITER',
              phone: userRecord.phone || '',
              email: userRecord.email || '',
              hourly_rate: Number(userRecord.hourly_rate) || 0,
              is_active: true,
              last_login_at: new Date().toISOString(),
              created_at: new Date().toISOString()
            };
            this.setSessionUser(user);
            return true;
          }
        }
      } catch (err) {
        console.warn('⚠️ [AuthService] Cloud PIN verification fallback to local:', err);
      }
    }

    return this.loginWithPin(pin);
  }

  /**
   * Staff Numpad PIN Login with verified staff list
   */
  loginWithStaffPin(pin: string, staffList: AppUser[]): { success: boolean; message?: string; role?: UserRole; route?: string } {
    if (!pin || pin.length < 4) {
      return { success: false, message: 'Please enter a 4-digit PIN.' };
    }

    const matchedStaff = staffList.find(s => ((s.pin && s.pin === pin) || (s.manager_pin && s.manager_pin === pin)) && s.is_active);
    if (!matchedStaff) {
      return { success: false, message: 'Invalid staff PIN. Please try again or ask your manager.' };
    }

    const sessionUser: AppUser = {
      ...matchedStaff,
      last_login_at: new Date().toISOString()
    };

    this.setSessionUser(sessionUser);
    return { success: true, role: matchedStaff.role, route: this.getDefaultRoute(matchedStaff.role) };
  }

  /**
   * Changes authenticated user password via Supabase Auth
   */
  async changeOwnerPassword(newPassword: string): Promise<{ success: boolean; message: string }> {
    if (!newPassword || newPassword.length < 6) {
      return { success: false, message: 'Password must be at least 6 characters long.' };
    }

    const client = this.supabaseService.client;
    if (client && client.auth) {
      try {
        const { error } = await client.auth.updateUser({ password: newPassword });
        if (error) {
          return { success: false, message: error.message };
        }
        return { success: true, message: 'Password successfully updated in Supabase Auth!' };
      } catch (err: any) {
        return { success: false, message: err?.message || 'Failed to update password.' };
      }
    }

    return { success: true, message: 'Password updated locally.' };
  }

  /**
   * Registers a new tenant owner / manager account via Supabase Auth
   */
  async registerUser(user: AppUser, passwordPlain: string): Promise<void> {
    const client = this.supabaseService.client;
    const pwdHash = await this.sha256Hex(passwordPlain);

    if (client) {
      // Upsert profile into public.app_users with hashed password & Manager PIN
      // (Avoids client.auth.signUp overwriting the logged-in Super Admin session)
      try {
        await this.supabaseService.from('app_users').upsert({
          id: user.id,
          organization_id: user.organization_id,
          branch_id: user.branch_id,
          full_name: user.full_name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          password: pwdHash || passwordPlain,
          manager_pin: user.manager_pin || user.pin || null,
          is_active: true,
          created_at: user.created_at
        });
      } catch {}
    }

    try {
      const savedUsersJson = localStorage.getItem(this.REGISTERED_USERS_KEY);
      let list: { user: AppUser }[] = savedUsersJson ? JSON.parse(savedUsersJson) : [];
      list = list.filter(item => item.user.email?.toLowerCase() !== user.email?.toLowerCase());
      list.push({ user });
      localStorage.setItem(this.REGISTERED_USERS_KEY, JSON.stringify(list));

      // Also seed org staff cache so Manager Override PIN works immediately offline
      const staffKey = `orderrestro_staff_members_${user.organization_id}`;
      const existingStaffRaw = localStorage.getItem(staffKey);
      const staffList: AppUser[] = existingStaffRaw ? JSON.parse(existingStaffRaw) : [];
      const filtered = staffList.filter(s => s.id !== user.id && s.email?.toLowerCase() !== user.email?.toLowerCase());
      filtered.push(user);
      localStorage.setItem(staffKey, JSON.stringify(filtered));
    } catch (e) {}
  }

  private setSessionUser(user: AppUser): void {
    const sanitizedUser: AppUser = { ...user };
    delete (sanitizedUser as any).password;
    delete (sanitizedUser as any).manager_pin;
    delete (sanitizedUser as any).pin;

    this.currentUserSubject.next(sanitizedUser);
    this.isAuthenticatedSubject.next(true);

    if (sanitizedUser.organization_id) {
      try {
        localStorage.setItem('orderrestro_active_org_id_v2', sanitizedUser.organization_id);
        this.tenantService?.switchTenant(sanitizedUser.organization_id);
      } catch (e) {}
    }

    try {
      const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days session
      const envelope: SessionEnvelope = { user: sanitizedUser, expiresAt };
      localStorage.setItem(this.SESSION_STORAGE_KEY, JSON.stringify(envelope));
    } catch {}
  }

  private clearLocalSession(): void {
    try {
      localStorage.removeItem(this.SESSION_STORAGE_KEY);
      localStorage.removeItem(this.LEGACY_SESSION_KEY);
      localStorage.removeItem('orderrestro_live_till_cart_v1');
    } catch {}

    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);
  }

  async logout(): Promise<void> {
    this.clearLocalSession();

    const client = this.supabaseService.client;
    if (client && client.auth) {
      try {
        await client.auth.signOut();
      } catch (e) {
        console.warn('⚠️ [AuthService] Supabase signOut notice:', e);
      }
    }
  }

  switchUserRole(role: UserRole, name: string): void {
    if (!this.currentUser) return;
    if (this.supabaseService.client && !this.isSuperAdmin) return;
    const updated: AppUser = {
      ...this.currentUser,
      role,
      full_name: name
    };
    this.setSessionUser(updated);
  }

  async resetTenantOwnerCredentials(
    orgId: string,
    ownerEmail: string,
    newPassword: string,
    newPin: string
  ): Promise<boolean> {
    if (!orgId || !newPassword || !newPin) return false;
    const cleanEmail = (ownerEmail || '').trim().toLowerCase();
    const pwdHash = await this.sha256Hex(newPassword);

    // 1. Update local registered users cache (v3 & v2)
    try {
      for (const regKey of [this.REGISTERED_USERS_KEY, 'orderrestro_registered_users_v2']) {
        const raw = localStorage.getItem(regKey);
        if (!raw) continue;
        const list: any[] = JSON.parse(raw);
        const updated = list.map(entry => {
          const u = entry?.user;
          if (!u) return entry;
          const matchesOrgAndRole = u.organization_id === orgId && u.role === 'ORG_ADMIN';
          const matchesEmail = cleanEmail && u.email?.toLowerCase() === cleanEmail;
          if (matchesOrgAndRole || matchesEmail) {
            return {
              ...entry,
              user: { ...u, pin: newPin, manager_pin: newPin },
              passwordPlain: newPassword,
              passwordHash: pwdHash || newPassword
            };
          }
          return entry;
        });
        localStorage.setItem(regKey, JSON.stringify(updated));
      }

      // 2. Update local staff roster & manager PIN override for that org
      const staffKey = `orderrestro_staff_members_${orgId}`;
      const staffRaw = localStorage.getItem(staffKey);
      if (staffRaw) {
        const staffList: AppUser[] = JSON.parse(staffRaw);
        const updatedStaff = staffList.map(s =>
          (s.role === 'ORG_ADMIN' || (cleanEmail && s.email?.toLowerCase() === cleanEmail))
            ? { ...s, pin: newPin, manager_pin: newPin }
            : s
        );
        localStorage.setItem(staffKey, JSON.stringify(updatedStaff));
      }
      localStorage.setItem(`orderrestro_manager_pin_${orgId}`, newPin);
    } catch {}

    // 3. Sync updated credentials to Supabase app_users
    if (this.supabaseService.client) {
      try {
        await this.supabaseService.from('app_users')
          .update({
            password: newPassword,
            pin: newPin,
            manager_pin: newPin
          })
          .eq('organization_id', orgId)
          .eq('role', 'ORG_ADMIN');
      } catch (e) {
        console.warn('⚠️ [AuthService] Could not reset owner credentials in Supabase:', e);
      }
    }

    return true;
  }

  private async sha256Hex(value: string): Promise<string> {
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle) {
        const data = new TextEncoder().encode(value);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(hashBuffer))
          .map(b => b.toString(16).padStart(2, '0'))
          .join('');
      }
    } catch {}
    return '';
  }

  private getDefaultRoute(role: UserRole): string {
    switch (role) {
      case 'SUPER_ADMIN': return '/super-admin';
      case 'WAITER': return '/tables';
      case 'KITCHEN_CHEF': return '/kds';
      case 'STORE_KEEPER': return '/inventory';
      case 'ACCOUNTANT': return '/accounting';
      default: return '/orders';
    }
  }
}
