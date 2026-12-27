import { Server } from 'socket.io';
import { registerMatchmakingHandlers } from './matchmaking.handlers';
import { registerSignalingHandlers } from './signaling.handlers';
import { registerChatHandlers } from './chat.handlers';
import { registerLifecycleHandlers } from './lifecycle.handlers';

export function registerSocketHandlers(io: Server): void {
    io.on('connection', (socket) => {
        console.log(`Socket Connected: ${socket.id}`);

        registerLifecycleHandlers(io, socket);
        registerMatchmakingHandlers(io, socket);
        registerSignalingHandlers(io, socket);
        registerChatHandlers(io, socket);
    });
}
