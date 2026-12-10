import { io, Socket } from 'socket.io-client';

// Use same host or fallback to localhost:5000
const SOCKET_URL = window.location.hostname === 'localhost' ? 'http://localhost:5000' : '/';

export const socket: Socket = io(SOCKET_URL, {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000
});

socket.on('connect', () => {
  console.log('[SafeHer Socket] Connected with ID:', socket.id);
});

socket.on('connect_error', (err) => {
  console.warn('[SafeHer Socket] Connection notice:', err.message);
});
