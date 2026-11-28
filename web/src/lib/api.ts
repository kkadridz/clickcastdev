/**
 * Client pour appeler l'API du serveur.
 *
 * Adresse de l'API :
 *  - en local (et si l'interface est servie par le serveur Node) : adresses relatives /api/… ;
 *  - interface hébergée ailleurs (Vercel) : VITE_API_URL, ex. https://clickcast-api.onrender.com
 *    (variable d'environnement lue à la compilation, jamais écrite en dur).
 *
 * Connexion : cookie de session (même adresse) ET jeton « Authorization: Bearer » (interface
 * hébergée ailleurs : le navigateur bloque les cookies d'un autre site).
 */
import type { ApiErrorBody } from '@baladna/shared';

/** Adresse du serveur (vide = même adresse que l'interface). */
export const API_ORIGIN = String(import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const API_BASE = `${API_ORIGIN}/api`;

/** Lien d'un média envoyé (image, vidéo, PDF). */
export const mediaUrl = (id: string) => `${API_BASE}/media/${id}`;

// --- Jeton de session du back-office ---------------------------------------------
const TOKEN_KEY = 'baladna.admin.token';
let authToken: string | null = (() => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
})();
export const getAuthToken = () => authToken;
export function setAuthToken(token: string | null) {
  authToken = token;
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* stockage indisponible : le jeton reste valable jusqu'au rechargement */
  }
}
const authHeader = (): Record<string, string> => (authToken ? { Authorization: `Bearer ${authToken}` } : {});

/** Erreur renvoyée par l'API, avec le message et les erreurs par champ. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/**
 * Entité courante (back-office) : envoyée avec chaque requête dans l'en-tête
 * X-Organization-Id. Le serveur vérifie que l'utilisateur y a accès.
 */
let organizationId: string | null = null;
export const setOrganizationHeader = (id: string | null) => {
  organizationId = id;
};
const orgHeader = (): Record<string, string> => (organizationId ? { 'X-Organization-Id': organizationId } : {});

/** Appelé quand la session a expiré (401) : le back-office renvoie vers la connexion. */
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn;
};

async function handle<T>(res: Response, path: string): Promise<T> {
  if (res.ok) {
    return (res.status === 204 ? undefined : await res.json()) as T;
  }
  let body: Partial<ApiErrorBody> = {};
  try {
    body = await res.json();
  } catch {
    // réponse non JSON
  }
  if (res.status === 401 && !path.startsWith('/auth/login')) onUnauthorized?.();
  throw new ApiError(res.status, body.error ?? `Erreur ${res.status}`, body.fields);
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: {
        ...authHeader(),
        ...orgHeader(),
        ...(options.body !== undefined && { 'Content-Type': 'application/json' }),
        ...options.headers,
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Serveur injoignable : vérifiez la connexion réseau');
  }
  return handle<T>(res, path);
}

/** Lecture simple (GET). */
export const apiGet = <T>(path: string) => api<T>(path);

/**
 * Envoi d'un gros fichier avec suivi de l'avancement (0 à 100).
 * (fetch ne sait pas suivre un envoi : on utilise XMLHttpRequest.)
 */
export function apiUploadWithProgress<T>(path: string, file: File, onProgress: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}${path}`);
    xhr.withCredentials = !API_ORIGIN;
    for (const [k, v] of Object.entries({ ...authHeader(), ...orgHeader() })) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Envoi interrompu : vérifiez la connexion réseau'));
    xhr.onload = () => {
      let body: Partial<ApiErrorBody> & T = {} as Partial<ApiErrorBody> & T;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // réponse non JSON
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else {
        if (xhr.status === 401) onUnauthorized?.();
        reject(new ApiError(xhr.status, body.error ?? `Erreur ${xhr.status}`, body.fields));
      }
    };
    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}

/** Envoi d'un fichier (formulaire multipart). */
export async function apiUpload<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: 'POST', body: form, credentials: 'same-origin', headers: { ...authHeader(), ...orgHeader() } });
  } catch {
    throw new ApiError(0, 'Serveur injoignable : vérifiez la connexion réseau');
  }
  return handle<T>(res, path);
}

/** Téléchargement d'un fichier produit par le serveur (ex. canevas Excel). */
export async function apiDownload(path: string, filename: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { credentials: 'same-origin', headers: { ...authHeader(), ...orgHeader() } })
  } catch {
    throw new ApiError(0, 'Serveur injoignable : vérifiez la connexion réseau');
  }
  if (!res.ok) await handle(res, path);
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
