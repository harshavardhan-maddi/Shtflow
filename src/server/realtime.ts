import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

export type RealtimeEventType =
  | 'attendance:updated'
  | 'task:updated'
  | 'report:updated'
  | 'leave:updated'
  | 'permission:updated'
  | 'holiday:updated'
  | 'employee:updated'
  | 'team:updated'
  | 'notification:created'
  | 'announcement:created'
  | 'settings:updated';

export interface RealtimeMessage {
  event: RealtimeEventType;
  entityId?: number | string;
  targetEmployeeId?: number;
  timestamp: string;
}

class RealtimeHub {
  private wss: WebSocketServer | null = null;

  attach(server: HttpServer) {
    if (this.wss) return;
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: WebSocket) => {
      ws.send(
        JSON.stringify({
          event: 'connected',
          timestamp: new Date().toISOString(),
        }),
      );

      ws.on('error', () => {
        // Ignore transient client socket errors
      });
    });
  }

  broadcast(event: RealtimeEventType, extra?: { entityId?: number | string; targetEmployeeId?: number }) {
    if (!this.wss) return;
    const payload: RealtimeMessage = {
      event,
      entityId: extra?.entityId,
      targetEmployeeId: extra?.targetEmployeeId,
      timestamp: new Date().toISOString(),
    };
    const serialized = JSON.stringify(payload);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }
}

export const realtimeHub = new RealtimeHub();
