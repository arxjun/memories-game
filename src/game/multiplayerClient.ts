import type {
  ClientToServerMessage,
  LobbyStatePayload,
  NetMatchEndPayload,
  NetMatchSnapshot,
  RoomSummary,
  ServerToClientMessage,
} from './protocol';
import type { AvatarConfig, GlobalChatMessage, PublicComment, TeamChatMessage } from './types';

import { getHostedGameUrl, isStandaloneMode } from './shareGame';

function getHttpApiBase(): string {
  if (typeof window === 'undefined') return '';
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    return '';
  }
  return getHostedGameUrl();
}

function getWsUrl(): string | null {
  if (typeof window === 'undefined') return null;
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }
  const hosted = getHostedGameUrl();
  if (!hosted) return null;
  return `${hosted.replace(/^http/i, 'ws')}/ws`;
}

export interface MultiplayerClientHandlers {
  onLobbyState: (lobby: LobbyStatePayload) => void;
  onMatchStarted: (snapshot: NetMatchSnapshot) => void;
  onMatchState: (snapshot: NetMatchSnapshot) => void;
  onMatchEnded: (payload: NetMatchEndPayload) => void;
  onChatMessage: (message: TeamChatMessage) => void;
  onGlobalChatHistory?: (messages: GlobalChatMessage[]) => void;
  onGlobalChatMessage?: (message: GlobalChatMessage) => void;
  onError: (message: string) => void;
  onConnectionChange: (connected: boolean) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private handlers: MultiplayerClientHandlers;
  private queue: ClientToServerMessage[] = [];
  private closedManually = false;

  constructor(handlers: MultiplayerClientHandlers) {
    this.handlers = handlers;
  }

  public connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    this.closedManually = false;

    const url = getWsUrl();
    if (!url) {
      return Promise.reject(
        new Error(
          isStandaloneMode()
            ? 'Live Multiplayer requires opening the online Kalikkalam link.'
            : 'Could not connect to multiplayer server.',
        ),
      );
    }

    return new Promise((resolve, reject) => {
      let socket: WebSocket;
      try {
        socket = new WebSocket(url);
      } catch {
        reject(new Error('Could not connect to multiplayer server.'));
        return;
      }
      this.ws = socket;

      socket.onopen = () => {
        this.handlers.onConnectionChange(true);
        while (this.queue.length > 0) {
          const msg = this.queue.shift();
          if (msg) socket.send(JSON.stringify(msg));
        }
        resolve();
      };

      socket.onmessage = (evt) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(evt.data as string) as ServerToClientMessage;
        } catch {
          return;
        }
        if (msg.type === 'lobby:state') {
          this.handlers.onLobbyState(msg.payload);
        } else if (msg.type === 'match:started') {
          this.handlers.onMatchStarted(msg.snapshot);
        } else if (msg.type === 'match:state') {
          this.handlers.onMatchState(msg.snapshot);
        } else if (msg.type === 'match:ended') {
          this.handlers.onMatchEnded(msg.payload);
        } else if (msg.type === 'chat:message') {
          this.handlers.onChatMessage(msg.message);
        } else if (msg.type === 'chat:global:history') {
          this.handlers.onGlobalChatHistory?.(msg.messages);
        } else if (msg.type === 'chat:global:message') {
          this.handlers.onGlobalChatMessage?.(msg.message);
        } else if (msg.type === 'room:error') {
          this.handlers.onError(msg.message);
        }
      };

      socket.onerror = () => {
        reject(new Error('Could not connect to multiplayer server.'));
      };

      socket.onclose = () => {
        this.handlers.onConnectionChange(false);
        this.ws = null;
        if (!this.closedManually) {
          this.handlers.onError('Disconnected from room.');
        }
      };
    });
  }

  public send(msg: ClientToServerMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else {
      this.queue.push(msg);
    }
  }

  public disconnect() {
    this.closedManually = true;
    this.queue = [];
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export async function fetchOpenRooms(): Promise<RoomSummary[]> {
  try {
    const base = getHttpApiBase();
    if (window.location.protocol === 'file:' && !base) return [];
    const res = await fetch(`${base}/api/rooms`);
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: RoomSummary[] };
    return data.rooms ?? [];
  } catch {
    return [];
  }
}

export async function fetchComments(mapId?: string): Promise<PublicComment[]> {
  try {
    const base = getHttpApiBase();
    if (window.location.protocol === 'file:' && !base) return [];
    const q = mapId && mapId !== 'all' ? `?mapId=${encodeURIComponent(mapId)}` : '';
    const res = await fetch(`${base}/api/comments${q}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { comments?: PublicComment[] };
    return data.comments ?? [];
  } catch {
    return [];
  }
}

export async function postComment(payload: {
  mapId: string;
  authorName: string;
  avatar: AvatarConfig;
  text: string;
}): Promise<PublicComment | null> {
  try {
    const base = getHttpApiBase();
    if (window.location.protocol === 'file:' && !base) return null;
    const res = await fetch(`${base}/api/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { comment?: PublicComment };
    return data.comment ?? null;
  } catch {
    return null;
  }
}

export async function likeComment(id: string): Promise<PublicComment | null> {
  try {
    const base = getHttpApiBase();
    if (window.location.protocol === 'file:' && !base) return null;
    const res = await fetch(`${base}/api/comments/${encodeURIComponent(id)}/like`, {
      method: 'POST',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { comment?: PublicComment };
    return data.comment ?? null;
  } catch {
    return null;
  }
}
