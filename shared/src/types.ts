/** Réponse de GET /api/health : état de santé du serveur. */
export interface HealthResponse {
  status: 'ok' | 'degraded';
  version: string;
  environment: string;
  database: 'ok' | 'error';
  time: string;
}
