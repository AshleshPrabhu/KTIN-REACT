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
        const socketInstance = io("https://ktin-backend-production.up.railway.app/", {
            transports: ['websocket'],
        });

        // Add error handling
        socketInstance.on("connect_error", (err) => {
            console.error("Connection Error:", err.message);
        });

        return socketInstance;
    }, []);

    return (
        <SocketContext.Provider value={socket}>
            {props.children}
        </SocketContext.Provider>
    );
};
