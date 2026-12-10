export function setupSocketIO(io) {
  io.on('connection', (socket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id}`);

    // Join room for specific live location session
    socket.on('join_live_session', (sessionId) => {
      socket.join(`session_${sessionId}`);
      console.log(`[Socket.IO] Client ${socket.id} joined live session: ${sessionId}`);
    });

    // Leave room
    socket.on('leave_live_session', (sessionId) => {
      socket.leave(`session_${sessionId}`);
    });

    // Real-time location stream from active navigator
    socket.on('stream_location', ({ sessionId, lat, lng, address, battery }) => {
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
