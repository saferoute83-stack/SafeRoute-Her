import { io, Socket } from 'socket.io-client';

// The website shares an origin with the server ('/'); on localhost dev the API
// runs on :5000. The packaged Android app has no origin server, so it must point
// at an absolute backend — set VITE_SOCKET_URL (usually the API host without the
// '/api' suffix) at build time alongside VITE_API_BASE.
const envSocket = (import.meta.env.VITE_SOCKET_URL || '').replace(/\/+$/, '');
const SOCKET_URL = envSocket
  ? envSocket
  : window.location.hostname === 'localhost' ? 'http://localhost:5000' : '/';

export const socket: Socket = io(SOCKET_URL, {
  autoConnect: false,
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
