/**
 * Session du back-office : sait qui est connecté, avec quels droits, et fournit login / logout.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Access, type AuthUser, type LoginInput } from '@baladna/shared';
import { setAuthToken, api, setUnauthorizedHandler } from '../lib/api';
import { DEFAULT_UI_LANG, useT } from './i18n';

interface AuthState {
  /** undefined = vérification en cours ; null = non connecté. */
  user: AuthUser | null | undefined;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  /** Recharge l'utilisateur et ses droits (après modification de ses rôles). */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);

  const refresh = useCallback(async () => {
    setUser(await api<AuthUser>('/auth/me').catch(() => null));
  }, []);

  useEffect(() => {
    void refresh();
    // Session expirée pendant l'utilisation → retour à l'écran de connexion.
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, [refresh]);

  const login = useCallback(async (input: LoginInput) => {
    const { token, ...me } = await api<AuthUser & { token?: string }>('/auth/login', { method: 'POST', body: input });
    if (token) setAuthToken(token);
    setUser(me);
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAuthToken(null);
    setUser(null);
  }, []);

  // Langue de l'interface : celle du compte (anglais si jamais choisie).
  // Après déconnexion, retour à l'anglais.
  const { setLang, setLangSaver } = useT();
  const checking = user === undefined;
  const userId = user?.id;
  const userLang = user?.language;
  useEffect(() => {
    if (checking) return; // vérification de la session en cours
    if (!userId) {
      setLang(DEFAULT_UI_LANG);
      setLangSaver(null);
      return;
    }
    setLang(userLang ?? DEFAULT_UI_LANG);
    // Un choix dans le sélecteur est enregistré dans le compte.
    setLangSaver((language) => {
      setUser((u) => (u ? { ...u, language } : u));
      void api('/auth/language', { method: 'PUT', body: { language } }).catch(() => undefined);
    });
  }, [checking, userId, userLang, setLang, setLangSaver]);

  return <AuthContext.Provider value={{ user, login, logout, refresh }}>{children}</AuthContext.Provider>;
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

/** Droits de l'utilisateur connecté (même calcul que le serveur). */
export function useAccess(): Access {
  const user = useUser();
  return useMemo(() => new Access(user.grants), [user.grants]);
}
