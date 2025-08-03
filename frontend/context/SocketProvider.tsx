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
        console.log('Connecting to socket URL:', socketUrl);
        
        const socketInstance = io(socketUrl, {
            transports: ['polling', 'websocket'],
            withCredentials: true,
            timeout: 30000,
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionAttempts: 5,
            autoConnect: true,
            forceNew: false,
        });

        // Add error handling
        socketInstance.on("connect_error", (err: any) => {
            console.error("Connection Error:", err.message);
            console.error("Error details:", err);
            console.error("Error type:", err.type);
            console.error("Error description:", err.description);
        });

        socketInstance.on("connect", () => {
            console.log("Socket connected successfully");
            console.log("Socket ID:", socketInstance.id);
        });

        socketInstance.on("disconnect", (reason) => {
            console.log("Socket disconnected:", reason);
        });

        socketInstance.on("reconnect", (attemptNumber) => {
            console.log("Socket reconnected after", attemptNumber, "attempts");
        });

        socketInstance.on("reconnect_error", (err) => {
            console.error("Reconnection error:", err);
        });

        socketInstance.on("reconnect_failed", () => {
            console.error("Reconnection failed after all attempts");
        });

        return socketInstance;
    }, []);

    return (
        <SocketContext.Provider value={socket}>
            {props.children}
        </SocketContext.Provider>
    );
};
