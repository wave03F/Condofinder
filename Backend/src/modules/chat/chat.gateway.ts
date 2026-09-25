import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { TokenService } from '../auth/token.service';
import { AppError } from '../../common/errors/app-error';
import { ChatService } from './chat.service';

interface AuthedSocket extends Socket {
  accountId?: string;
  expireTimer?: NodeJS.Timeout;
}

/**
 * Chat WebSocket gateway (Req 13). Authenticates the access token on connect
 * (Req 13.1, 13.2), persists messages before emitting ack/deliver (Req 13.6,
 * 13.7), supports reconnect by last message id (Req 13.8), read receipts
 * (Req 13.11), and closes the socket within 60s of token expiry (Req 13.10).
 */
@WebSocketGateway({ namespace: '/ws/chat', cors: true })
export class ChatGateway implements OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly tokens: TokenService,
    private readonly chat: ChatService,
  ) {}

  /** Authenticates on connect; rejects/closes invalid tokens (Req 13.1, 13.2). */
  async handleConnection(client: AuthedSocket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      client.emit('auth_error', { reason: 'missing_token' });
      client.disconnect(true); // Req 13.2
      return;
    }
    try {
      const user = await this.tokens.verifyAccessToken(token);
      client.accountId = user.id;
      this.scheduleExpiryClose(client, token);
    } catch {
      client.emit('auth_error', { reason: 'invalid_token' }); // Req 13.2
      client.disconnect(true);
    }
  }

  /**
   * When the access token expires, notify the client to re-authenticate and
   * close within 60 seconds (Req 13.10).
   */
  private scheduleExpiryClose(client: AuthedSocket, token: string): void {
    const expMs = this.tokenExpiryMs(token);
    if (expMs === null) return;
    const delay = Math.max(0, expMs - Date.now());
    client.expireTimer = setTimeout(() => {
      client.emit('reauth_required', { reason: 'token_expired' });
      // Close within 60s of expiry (Req 13.10).
      setTimeout(() => client.disconnect(true), 60_000).unref?.();
    }, delay);
    client.expireTimer.unref?.();
  }

  @SubscribeMessage('join')
  async onJoin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { conversationId: string },
  ): Promise<{ ok: boolean }> {
    const accountId = this.requireAuth(client);
    await this.chat.getParticipantConversationOrThrow(data.conversationId, accountId); // Req 13.12
    await client.join(this.room(data.conversationId));
    return { ok: true };
  }

  /**
   * Send a message: persist first, then emit ack to sender and deliver to the
   * room (Req 13.6, 13.7).
   */
  @SubscribeMessage('send')
  async onSend(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { conversationId: string; body: string },
  ): Promise<{ ok: boolean; message?: unknown; error?: unknown }> {
    const accountId = this.requireAuth(client);
    try {
      // Persist before emitting anything (Req 13.6).
      const message = await this.chat.sendMessage(data.conversationId, accountId, data.body);
      // Ensure the sender is in the room so it also receives the broadcast.
      await client.join(this.room(data.conversationId));
      // Deliver to everyone in the room (including other participant) (Req 13.6).
      this.server.to(this.room(data.conversationId)).emit('message', message);
      // Ack to sender with server id + timestamp (Req 13.7).
      return { ok: true, message };
    } catch (err) {
      return { ok: false, error: this.errorPayload(err) };
    }
  }

  @SubscribeMessage('read')
  async onRead(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { conversationId: string },
  ): Promise<{ ok: boolean }> {
    const accountId = this.requireAuth(client);
    await this.chat.markRead(data.conversationId, accountId); // Req 13.11
    this.server.to(this.room(data.conversationId)).emit('read', {
      conversationId: data.conversationId,
      participantId: accountId,
      at: new Date().toISOString(),
    });
    return { ok: true };
  }

  /** Reconnect: fetch messages newer than the client's last known id (Req 13.8). */
  @SubscribeMessage('sync')
  async onSync(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { conversationId: string; afterMessageId?: string },
  ): Promise<{ ok: boolean; messages: unknown[] }> {
    const accountId = this.requireAuth(client);
    const messages = await this.chat.messagesAfter(
      data.conversationId,
      accountId,
      data.afterMessageId ?? null,
    );
    return { ok: true, messages };
  }

  // ── helpers ────────────────────────────────────────────────

  private room(conversationId: string): string {
    return `conversation:${conversationId}`;
  }

  private requireAuth(client: AuthedSocket): string {
    if (!client.accountId) {
      throw AppError.unauthorized('Not authenticated');
    }
    return client.accountId;
  }

  private extractToken(client: AuthedSocket): string | null {
    const auth = client.handshake.auth as { token?: string } | undefined;
    if (auth?.token) return auth.token;
    const header = client.handshake.headers.authorization;
    if (typeof header === 'string' && header.toLowerCase().startsWith('bearer ')) {
      return header.slice(7).trim();
    }
    return null;
  }

  private tokenExpiryMs(token: string): number | null {
    try {
      const [, payload] = token.split('.');
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        exp?: number;
      };
      return decoded.exp ? decoded.exp * 1000 : null;
    } catch {
      return null;
    }
  }

  private errorPayload(err: unknown): { code: string; message: string; retryAfter?: string } {
    if (err instanceof AppError) {
      return {
        code: err.code,
        message: err.message,
        retryAfter: err.headers['Retry-After'],
      };
    }
    return { code: 'INTERNAL_ERROR', message: 'Unexpected error' };
  }
}
