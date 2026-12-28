import { Server } from 'socket.io';
import { registerMatchmakingHandlers } from './matchmaking.handlers';
import { registerSignalingHandlers } from './signaling.handlers';
import { registerChatHandlers } from './chat.handlers';
import { registerLifecycleHandlers } from './lifecycle.handlers';
import {
    createSocketAuthMiddleware,
    defaultFindUserById,
    FindUserById,
} from './socketAuth.middleware';

export interface RegisterSocketHandlersOptions {
    findUserById?: FindUserById;
}

export function registerSocketHandlers(
    io: Server,
    options: RegisterSocketHandlersOptions = {}
): void {
    const findUserById = options.findUserById ?? defaultFindUserById;

    io.use(createSocketAuthMiddleware(findUserById));

    io.on('connection', (socket) => {
        console.log(`Socket Connected: ${socket.id}`);

        registerLifecycleHandlers(io, socket);
        registerMatchmakingHandlers(io, socket);
        registerSignalingHandlers(io, socket);
        registerChatHandlers(io, socket);
    });
}
