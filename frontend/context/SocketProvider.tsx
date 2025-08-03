"use client"
import React, { createContext, useMemo, useContext } from "react";
import { io } from "socket.io-client";

import { Socket } from "socket.io-client";

const SocketContext = createContext<Socket | null>(null);

export const useSocket = () => {
    const socket = useContext(SocketContext);
    return socket;
};

interface SocketProviderProps {
    children: React.ReactNode;
}

export const SocketProvider: React.FC<SocketProviderProps> = (props) => {
    const socket = useMemo(() => {
        const socketUrl = import.meta.env.VITE_SOCKET_URL || "https://ktin-backend-production.up.railway.app";
        const socketInstance = io(socketUrl, {
            transports: ['websocket', 'polling'], // Add polling as fallback
            withCredentials: true, // Important for CORS with cookies
            forceNew: true,
        });

        // Add error handling
        socketInstance.on("connect_error", (err) => {
            console.error("Connection Error:", err.message);
            console.error("Error details:", err);
        });

        socketInstance.on("connect", () => {
            console.log("Socket connected successfully");
        });

        socketInstance.on("disconnect", (reason) => {
            console.log("Socket disconnected:", reason);
        });

        return socketInstance;
    }, []);

    return (
        <SocketContext.Provider value={socket}>
            {props.children}
        </SocketContext.Provider>
    );
};
