import { io, type Socket } from 'socket.io-client';

const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;

export function createGameSocket(token: string): Socket {
  return io(socketUrl, { auth: { token }, transports: ['websocket'] });
}
