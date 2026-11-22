/**
 * Temps réel (Socket.IO).
 *
 * Deux espaces séparés :
 *  - /player : les écrans (authentifiés plus tard par leur jeton d'écran)
 *  - /admin  : le back-office (authentifié plus tard par la session RH)
 * Pour l'instant, on journalise simplement les connexions.
 */
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';

export let io: Server;

export function setupRealtime(httpServer: HttpServer): Server {
  // Même origine que l'interface web (servie par Express ou via le proxy Vite) :
  // aucune configuration CORS n'est nécessaire.
  io = new Server(httpServer);

  for (const name of ['/player', '/admin'] as const) {
    io.of(name).on('connection', (socket) => {
      console.log(`[temps réel] connexion ${name} (${socket.id})`);
      socket.on('disconnect', () => {
        console.log(`[temps réel] déconnexion ${name} (${socket.id})`);
      });
    });
  }

  return io;
}
