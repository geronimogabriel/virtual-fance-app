import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

export const useSocket = (onTelemetryUpdate: (data: any) => void) => {
  const socketRef = useRef<any>(null);
  const [isConnected, setIsConnected] = useState(false);
  const SOCKET_URL = "http://192.168.0.125:3000"; 

  useEffect(() => {
    socketRef.current = io(SOCKET_URL, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketRef.current.on("connect", () => {
      setIsConnected(true);
    });

    socketRef.current.on("disconnect", () => {
      setIsConnected(false);
    });

    socketRef.current.on("telemetry", onTelemetryUpdate);

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, [onTelemetryUpdate]);

  return { isConnected };
};