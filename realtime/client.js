"use client";

import { io } from "socket.io-client";

let socket = null;

export function getSocket() {
  // Connect only after the legacy Socket.IO service has been configured.
  if (typeof window === "undefined" || process.env.NEXT_PUBLIC_ENABLE_SOCKET_IO !== "true") return null;

  if (!socket) {
    socket = io({
      path: "/api/realtime",
      autoConnect: true,
      withCredentials: true,
      // HTTP polling works through the Next.js rewrite and the port 3000 tunnel.
      transports: ["polling"],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
      timeout: 10000,
    });

  }

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function subscribeToEvent(event, callback) {
  const s = getSocket();
  if (!s) return () => {};
  s.on(event, callback);
  return () => s.off(event, callback);
}

const socketInstance = {
  emit: (event, ...args) => {
    const s = getSocket();
    if (s) s.emit(event, ...args);
  },
  on: (event, callback) => {
    const s = getSocket();
    if (s) s.on(event, callback);
  },
  off: (event, callback) => {
    const s = getSocket();
    if (s) s.off(event, callback);
  },
  disconnect: () => {
    disconnectSocket();
  },
  get connected() {
    return socket ? socket.connected : false;
  },
};

export default socketInstance;
