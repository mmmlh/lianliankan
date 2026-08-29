import { io, type Socket } from 'socket.io-client';

const socketUrl = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';

export function createGameSocket(token: string): Socket {
  return io(socketUrl, { auth: { token }, transports: ['websocket'] });
}
