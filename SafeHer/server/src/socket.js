import { verifyJwt } from './auth-middleware.js';

export function setupSocketIO(io) {
  // Attach the authenticated user to the socket when a valid JWT is supplied in
  // the handshake auth payload: io(url, { auth: { token } }). Connections without
  // a token are still allowed (public share-link viewers) but cannot stream.
  io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (token) {
      try { socket.user = verifyJwt(token); } catch { /* unauthenticated viewer */ }
    }
    next();
  });

  io.on('connection', (socket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id}`);

    // Join a session room. Access is by knowledge of the unguessable session id
    // (capability model), matching the public share-link GET on /api/live/:id.
    socket.on('join_live_session', (sessionId) => {
      socket.join(`session_${sessionId}`);
      console.log(`[Socket.IO] Client ${socket.id} joined live session: ${sessionId}`);
    });

    // Leave room
    socket.on('leave_live_session', (sessionId) => {
      socket.leave(`session_${sessionId}`);
    });

    // Live-location tracker rooms (SOS → Trusted Contacts). A recipient page
    // joins by the unguessable share token to receive push updates. Joining is
    // read-only: recipients never publish, so no auth is required to listen.
    socket.on('join_track', (token) => {
      if (typeof token === 'string' && token.length >= 16) {
        socket.join(`track_${token}`);
      }
    });
    socket.on('leave_track', (token) => {
      socket.leave(`track_${token}`);
    });

    // Real-time location stream — only an AUTHENTICATED socket may publish,
    // preventing anonymous location spoofing into a session room.
    socket.on('stream_location', ({ sessionId, lat, lng, address, battery }) => {
      if (!socket.user) return; // ignore unauthenticated stream attempts
      socket.to(`session_${sessionId}`).emit('location_update', {
        id: sessionId,
        current_lat: lat,
        current_lng: lng,
        current_address: address,
        battery_percent: battery,
        updated_at: new Date().toISOString()
      });
    });

    // Disconnect
    socket.on('disconnect', () => {
      console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
    });
  });
}
