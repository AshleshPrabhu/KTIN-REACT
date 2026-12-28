import { Server, Socket } from 'socket.io';
import { verifyAuthorizedPeer } from '../services/matchmaking.service';
import { getAuthenticatedUser } from './socketAuth.middleware';
import {
    emitSocketError,
    validateCallAnswerPayload,
    validateCallOfferPayload,
    validateIceCandidatePayload,
    validateTargetSocketPayload,
} from './socketValidation';

export function registerSignalingHandlers(io: Server, socket: Socket): void {
    socket.on('user:call', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(socket, 'user:call', 'UNAUTHORIZED', 'Authentication required.');
                return;
            }

            const validation = validateCallOfferPayload(data);
            if (!validation.ok) {
                emitSocketError(socket, 'user:call', 'INVALID_PAYLOAD', validation.message);
                return;
            }

            const { to, offer, sessionId } = validation.value;
            const peerContext = verifyAuthorizedPeer(io, socket, to);
            if (!peerContext) {
                emitSocketError(
                    socket,
                    'user:call',
                    'FORBIDDEN',
                    'Target user is not in your active room.'
                );
                return;
            }

            io.to(peerContext.peer.socketId).emit('incomming:call', {
                id: socket.id,
                offer,
                email: authUser.email,
                sessionId,
            });
        } catch (error) {
            console.log('user call error in backend', error);
            emitSocketError(socket, 'user:call', 'INVALID_PAYLOAD', 'Failed to initiate call.');
        }
    });

    socket.on('call:accepted', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(socket, 'call:accepted', 'UNAUTHORIZED', 'Authentication required.');
                return;
            }

            const validation = validateCallAnswerPayload(data);
            if (!validation.ok) {
                emitSocketError(socket, 'call:accepted', 'INVALID_PAYLOAD', validation.message);
                return;
            }

            const { to, ans, sessionId } = validation.value;
            const peerContext = verifyAuthorizedPeer(io, socket, to);
            if (!peerContext) {
                emitSocketError(
                    socket,
                    'call:accepted',
                    'FORBIDDEN',
                    'Target user is not in your active room.'
                );
                return;
            }

            io.to(peerContext.peer.socketId).emit('call:accepted', {
                id: socket.id,
                ans,
                email: authUser.email,
                sessionId,
            });
            io.to(socket.id).emit('call:accepted:urs', {
                id: socket.id,
            });
        } catch (error) {
            console.log('call accept error in backend', error);
            emitSocketError(socket, 'call:accepted', 'INVALID_PAYLOAD', 'Failed to accept call.');
        }
    });

    socket.on('peer:negotiation:needed', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(
                    socket,
                    'peer:negotiation:needed',
                    'UNAUTHORIZED',
                    'Authentication required.'
                );
                return;
            }

            const validation = validateCallOfferPayload(data);
            if (!validation.ok) {
                emitSocketError(
                    socket,
                    'peer:negotiation:needed',
                    'INVALID_PAYLOAD',
                    validation.message
                );
                return;
            }

            const { to, offer, sessionId } = validation.value;
            const peerContext = verifyAuthorizedPeer(io, socket, to);
            if (!peerContext) {
                emitSocketError(
                    socket,
                    'peer:negotiation:needed',
                    'FORBIDDEN',
                    'Target user is not in your active room.'
                );
                return;
            }

            io.to(peerContext.peer.socketId).emit('peer:negotiation:needed', {
                id: socket.id,
                offer,
                email: authUser.email,
                sessionId,
            });
        } catch (error) {
            console.log('peer negotiation error in backend', error);
            emitSocketError(
                socket,
                'peer:negotiation:needed',
                'INVALID_PAYLOAD',
                'Negotiation failed.'
            );
        }
    });

    socket.on('peer:negotiation:done', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(
                    socket,
                    'peer:negotiation:done',
                    'UNAUTHORIZED',
                    'Authentication required.'
                );
                return;
            }

            const validation = validateCallAnswerPayload(data);
            if (!validation.ok) {
                emitSocketError(
                    socket,
                    'peer:negotiation:done',
                    'INVALID_PAYLOAD',
                    validation.message
                );
                return;
            }

            const { to, ans, sessionId } = validation.value;
            const peerContext = verifyAuthorizedPeer(io, socket, to);
            if (!peerContext) {
                emitSocketError(
                    socket,
                    'peer:negotiation:done',
                    'FORBIDDEN',
                    'Target user is not in your active room.'
                );
                return;
            }

            io.to(peerContext.peer.socketId).emit('peer:negotiation:final', {
                id: socket.id,
                ans,
                email: authUser.email,
                sessionId,
            });
        } catch (error) {
            console.log('peer nego done error in backend', error);
            emitSocketError(
                socket,
                'peer:negotiation:done',
                'INVALID_PAYLOAD',
                'Negotiation completion failed.'
            );
        }
    });

    socket.on('peer:negotiation:final:done', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(
                    socket,
                    'peer:negotiation:final:done',
                    'UNAUTHORIZED',
                    'Authentication required.'
                );
                return;
            }

            const validation = validateTargetSocketPayload(data);
            if (!validation.ok) {
                emitSocketError(
                    socket,
                    'peer:negotiation:final:done',
                    'INVALID_PAYLOAD',
                    validation.message
                );
                return;
            }

            const { to, sessionId } = validation.value;
            const peerContext = verifyAuthorizedPeer(io, socket, to);
            if (!peerContext) {
                emitSocketError(
                    socket,
                    'peer:negotiation:final:done',
                    'FORBIDDEN',
                    'Target user is not in your active room.'
                );
                return;
            }

            io.to(peerContext.peer.socketId).emit('peer:negotiation:final:done', {
                id: socket.id,
                email: authUser.email,
                sessionId,
            });
        } catch (error) {
            console.log('peer nego final error in backend ', error);
            emitSocketError(
                socket,
                'peer:negotiation:final:done',
                'INVALID_PAYLOAD',
                'Negotiation finalization failed.'
            );
        }
    });

    socket.on('ice-candidate', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(socket, 'ice-candidate', 'UNAUTHORIZED', 'Authentication required.');
                return;
            }

            const validation = validateIceCandidatePayload(data);
            if (!validation.ok) {
                emitSocketError(socket, 'ice-candidate', 'INVALID_PAYLOAD', validation.message);
                return;
            }

            const { candidate, to, sessionId } = validation.value;
            const peerContext = verifyAuthorizedPeer(io, socket, to);
            if (!peerContext) {
                emitSocketError(
                    socket,
                    'ice-candidate',
                    'FORBIDDEN',
                    'Target user is not in your active room.'
                );
                return;
            }

            socket
                .to(peerContext.peer.socketId)
                .emit('ice-candidate', { candidate, sessionId });
        } catch (error) {
            console.log('ice candidate error in backend', error);
            emitSocketError(
                socket,
                'ice-candidate',
                'INVALID_PAYLOAD',
                'Failed to relay ICE candidate.'
            );
        }
    });
}
