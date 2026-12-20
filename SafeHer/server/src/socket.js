import { db } from './supabase.js';

// Read-only push rooms. All writes go through the owner-authenticated HTTP
// routers, including older clients. Never log a tracking capability.
export function setupSocketIO(io) {
  io.on('connection', socket => {
    function join(prefix, token) {
      if (typeof token !== 'string' || token.length < 16 || token.length > 128) return;
      if (db.getPublicShareView(token).status === 'active') socket.join(prefix + token);
    }
    socket.on('join_track', token => join('track_', token));
    socket.on('join_live_session', token => join('session_', token));
    socket.on('leave_track', token => { if (typeof token === 'string') socket.leave('track_' + token); });
    socket.on('leave_live_session', token => { if (typeof token === 'string') socket.leave('session_' + token); });
  });
}
