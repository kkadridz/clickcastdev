/**
 * Petit client pour appeler l'API du serveur.
 * Les adresses sont relatives (/api/...) : l'interface et l'API sont
 * servies depuis la même adresse, en local comme dans le cloud.
 */
export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`Erreur ${res.status} sur ${path}`);
  return (await res.json()) as T;
}
