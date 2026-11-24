/**
 * Client pour appeler l'API du serveur.
 * Les adresses sont relatives (/api/...) : l'interface et l'API sont
 * servies depuis la même adresse, en local comme dans le cloud.
 * Le cookie de session est envoyé automatiquement par le navigateur.
 */
import type { ApiErrorBody } from '@baladna/shared';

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
    res = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: {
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
    xhr.open('POST', `/api${path}`);
    xhr.withCredentials = true;
    for (const [k, v] of Object.entries(orgHeader())) xhr.setRequestHeader(k, v);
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
    res = await fetch(`/api${path}`, { method: 'POST', body: form, credentials: 'same-origin', headers: orgHeader() });
  } catch {
    throw new ApiError(0, 'Serveur injoignable : vérifiez la connexion réseau');
  }
  return handle<T>(res, path);
}

/** Téléchargement d'un fichier produit par le serveur (ex. canevas Excel). */
export async function apiDownload(path: string, filename: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { credentials: 'same-origin', headers: orgHeader() });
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
