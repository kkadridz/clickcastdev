/**
 * Session du back-office : sait qui est connecté et fournit login / logout.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AuthUser, LoginInput } from '@baladna/shared';
import { api, setUnauthorizedHandler } from '../lib/api';

interface AuthState {
  /** undefined = vérification en cours ; null = non connecté. */
  user: AuthUser | null | undefined;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);

  useEffect(() => {
    api<AuthUser>('/auth/me')
      .then(setUser)
      .catch(() => setUser(null));
    // Session expirée pendant l'utilisation → retour à l'écran de connexion.
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    setUser(await api<AuthUser>('/auth/login', { method: 'POST', body: input }));
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}

/** Utilisateur connecté (à n'utiliser que dans les pages protégées). */
export function useUser(): AuthUser {
  const { user } = useAuth();
  if (!user) throw new Error('Aucun utilisateur connecté');
  return user;
}
