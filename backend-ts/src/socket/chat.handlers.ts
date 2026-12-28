import { Server, Socket } from 'socket.io';
import { verifyAuthorizedPeer } from '../services/matchmaking.service';
import { getAuthenticatedUser } from './socketAuth.middleware';
import {
    emitSocketError,
    validateMessageSendPayload,
    validateTargetSocketPayload,
} from './socketValidation';

export function registerChatHandlers(io: Server, socket: Socket): void {
    socket.on('typing', (data: unknown) => {
        const authUser = getAuthenticatedUser(socket);
        if (!authUser) {
            emitSocketError(socket, 'typing', 'UNAUTHORIZED', 'Authentication required.');
            return;
        }

        const validation = validateTargetSocketPayload(data);
        if (!validation.ok) {
            emitSocketError(socket, 'typing', 'INVALID_PAYLOAD', validation.message);
            return;
        }

        const peerContext = verifyAuthorizedPeer(io, socket, validation.value.to);
        if (!peerContext) {
            emitSocketError(
                socket,
                'typing',
                'FORBIDDEN',
                'Target user is not in your active room.'
            );
            return;
        }

        io.to(peerContext.peer.socketId).emit('typing');
    });

    socket.on('notTyping', (data: unknown) => {
        const authUser = getAuthenticatedUser(socket);
        if (!authUser) {
            emitSocketError(socket, 'notTyping', 'UNAUTHORIZED', 'Authentication required.');
            return;
        }

        const validation = validateTargetSocketPayload(data);
        if (!validation.ok) {
            emitSocketError(socket, 'notTyping', 'INVALID_PAYLOAD', validation.message);
            return;
        }

        const peerContext = verifyAuthorizedPeer(io, socket, validation.value.to);
        if (!peerContext) {
            emitSocketError(
                socket,
                'notTyping',
                'FORBIDDEN',
                'Target user is not in your active room.'
            );
            return;
        }

        io.to(peerContext.peer.socketId).emit('notTyping');
    });

    socket.on('message:send', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(socket, 'message:send', 'UNAUTHORIZED', 'Authentication required.');
                return;
            }

            const validation = validateMessageSendPayload(data);
            if (!validation.ok) {
                emitSocketError(socket, 'message:send', 'INVALID_PAYLOAD', validation.message);
                return;
            }

            const { to, message } = validation.value;
            const peerContext = verifyAuthorizedPeer(io, socket, to);
            if (!peerContext) {
                emitSocketError(
                    socket,
                    'message:send',
                    'FORBIDDEN',
                    'Target user is not in your active room.'
                );
                return;
            }

            io.to(peerContext.peer.socketId).emit('message:receive', {
                message,
            });
        } catch (error) {
            console.log('send message error in backend', error);
            emitSocketError(socket, 'message:send', 'INVALID_PAYLOAD', 'Failed to send message.');
        }
    });
}
