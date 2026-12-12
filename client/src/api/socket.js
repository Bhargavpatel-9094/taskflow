import { io } from 'socket.io-client';

let socket = null;

/** Single shared Socket.IO connection, authenticated by the same httpOnly cookie as the API. */
export function getSocket() {
  if (!socket) {
    const apiUrl = import.meta.env.VITE_API_URL;
    const origin = apiUrl ? new URL(apiUrl, window.location.origin).origin : undefined;
    socket = io(origin, { withCredentials: true, transports: ['websocket', 'polling'] });
  }
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
