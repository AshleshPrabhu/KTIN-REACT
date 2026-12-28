import { Server, Socket } from 'socket.io';
import { SocketErrorPayload } from '../types/socket.types';
import {
    getMatchByRoom,
    leaveMatchRoom,
    markSocketLeftRoom,
    removeMatchByRoom,
    removeQueueEntryOwnedBy,
    verifyAuthorizedPeer,
    verifyMatchMembership,
} from '../services/matchmaking.service';
import {
    cleanupSocketOnDisconnect,
    cleanupSocketOnError,
} from '../services/socket-cleanup.service';
import { getAuthenticatedUser } from './socketAuth.middleware';
import {
    emitSocketError,
    validateBrowserClosingPayload,
    validateDisconnectCallPayload,
    validateLeaveRoomPayload,
    validateMediaPermissionDeniedPayload,
    validateOptionalTargetSocketPayload,
    validateSkipPayload,
} from './socketValidation';

export function registerLifecycleHandlers(io: Server, socket: Socket): void {
    socket.on('error', (err: SocketErrorPayload) => {
        try {
            console.error(`Socket Error: ${err?.message ?? 'Unknown error'}`);
            cleanupSocketOnError(socket.id, io);
        } catch {
            console.log('error occured');
        }
    });

    socket.on('media:permission:denied', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(
                    socket,
                    'media:permission:denied',
                    'UNAUTHORIZED',
                    'Authentication required.'
                );
                return;
            }

            const validation = validateMediaPermissionDeniedPayload(data);
            if (!validation.ok) {
                emitSocketError(
                    socket,
                    'media:permission:denied',
                    'INVALID_PAYLOAD',
                    validation.message
                );
                return;
            }

            const { to, room, sessionId } = validation.value;
            if (!getMatchByRoom(room)) {
                return;
            }

            const membership = verifyMatchMembership(io, socket, room, {
                expectedPeerSocketId: to,
            });
            if (!membership) {
                emitSocketError(
                    socket,
                    'media:permission:denied',
                    'FORBIDDEN',
                    'You are not authorized for this room or peer.'
                );
                return;
            }

            const removedMatch = removeMatchByRoom(room);
            if (!removedMatch) {
                return;
            }
            leaveMatchRoom(io, removedMatch);

            if (removeQueueEntryOwnedBy(authUser.email, socket.id)) {
                console.log(`Removed ${authUser.email} from queue due to permission denial`);
            }

            if (membership.peerSocket) {
                io.to(membership.peerSocket.id).emit('media:permission:denied:remote', {
                    message: 'Other user denied camera/microphone access',
                    room,
                    sessionId,
                });
            }
        } catch (error) {
            console.error('Error in media permission denied handler:', error);
        }
    });

    socket.on('skip', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(socket, 'skip', 'UNAUTHORIZED', 'Authentication required.');
                return;
            }

            const validation = validateSkipPayload(data);
            if (!validation.ok) {
                emitSocketError(socket, 'skip', 'INVALID_PAYLOAD', validation.message);
                return;
            }

            const { to, room, sessionId } = validation.value;
            if (!getMatchByRoom(room)) {
                return;
            }

            const membership = verifyMatchMembership(io, socket, room, {
                expectedPeerSocketId: to,
                requireJoined: true,
            });
            if (!membership) {
                emitSocketError(
                    socket,
                    'skip',
                    'FORBIDDEN',
                    'You are not authorized to skip this room or peer.'
                );
                return;
            }

            const removedMatch = removeMatchByRoom(room);
            if (!removedMatch) {
                return;
            }
            leaveMatchRoom(io, removedMatch);

            console.log('Skip call received for:', membership.peer?.socketId, 'in room:', room);

            socket.emit('skip', { room, sessionId });
            if (membership.peerSocket) {
                io.to(membership.peerSocket.id).emit('skip', { room, sessionId });
            }
        } catch (error) {
            console.error('Error in skip handler:', error);
            socket.emit('error:call');
        }
    });

    socket.on('leave:room', (data: unknown) => {
        const authUser = getAuthenticatedUser(socket);
        if (!authUser) {
            emitSocketError(socket, 'leave:room', 'UNAUTHORIZED', 'Authentication required.');
            return;
        }

        const validation = validateLeaveRoomPayload(data);
        if (!validation.ok) {
            emitSocketError(socket, 'leave:room', 'INVALID_PAYLOAD', validation.message);
            return;
        }

        const { room } = validation.value;
        if (room === socket.id) {
            return;
        }

        if (socket.rooms.has(room)) {
            socket.leave(room);
        }
        markSocketLeftRoom(room, socket.id);
    });

    socket.on('error:call', (data: unknown) => {
        const authUser = getAuthenticatedUser(socket);
        if (!authUser) {
            emitSocketError(socket, 'error:call', 'UNAUTHORIZED', 'Authentication required.');
            return;
        }

        const validation = validateOptionalTargetSocketPayload(data);
        if (!validation.ok) {
            emitSocketError(socket, 'error:call', 'INVALID_PAYLOAD', validation.message);
            return;
        }

        socket.emit('error:call');

        if (validation.value.to) {
            const peerContext = verifyAuthorizedPeer(io, socket, validation.value.to);
            if (!peerContext) {
                emitSocketError(
                    socket,
                    'error:call',
                    'FORBIDDEN',
                    'Target user is not in your active room.'
                );
                return;
            }
            io.to(peerContext.peer.socketId).emit('error:call');
        }
    });

    socket.on('browser:closing', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(
                    socket,
                    'browser:closing',
                    'UNAUTHORIZED',
                    'Authentication required.'
                );
                return;
            }

            const validation = validateBrowserClosingPayload(data);
            if (!validation.ok) {
                emitSocketError(
                    socket,
                    'browser:closing',
                    'INVALID_PAYLOAD',
                    validation.message
                );
                return;
            }

            const { remote, room } = validation.value;
            if (!getMatchByRoom(room)) {
                return;
            }

            const membership = verifyMatchMembership(io, socket, room, {
                expectedPeerSocketId: remote,
            });
            if (!membership) {
                emitSocketError(
                    socket,
                    'browser:closing',
                    'FORBIDDEN',
                    'You are not authorized for this room or peer.'
                );
                return;
            }

            const removedMatch = removeMatchByRoom(room);
            if (!removedMatch) {
                return;
            }
            leaveMatchRoom(io, removedMatch);

            console.log(
                `Browser closing for user: ${authUser.email}, remote: ${membership.peer?.socketId}, room: ${room}`
            );

            if (removeQueueEntryOwnedBy(authUser.email, socket.id)) {
                console.log(`Removed ${authUser.email} from queue due to browser close`);
            }

            if (membership.peerSocket) {
                io.to(membership.peerSocket.id).emit('user:disconnected:auto_skip', {
                    message: 'Other user closed their browser',
                    room,
                    reason: 'browser_close',
                });
            }
        } catch (error) {
            console.log('Browser closing handler error:', error);
        }
    });

    socket.on('disconnect', (reason) => {
        try {
            console.log(`Socket Disconnected: ${socket.id}, Reason: ${reason}`);
            cleanupSocketOnDisconnect(socket, reason, io);
        } catch (error) {
            console.log('Error during disconnect cleanup:', error);
        }
    });

    socket.on('disconnect:call', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(
                    socket,
                    'disconnect:call',
                    'UNAUTHORIZED',
                    'Authentication required.'
                );
                return;
            }

            const validation = validateDisconnectCallPayload(data);
            if (!validation.ok) {
                emitSocketError(
                    socket,
                    'disconnect:call',
                    'INVALID_PAYLOAD',
                    validation.message
                );
                return;
            }

            const { remote, room, isReload = false, isStop = false } = validation.value;
            if (!getMatchByRoom(room)) {
                return;
            }

            const membership = verifyMatchMembership(io, socket, room, {
                expectedPeerSocketId: remote,
            });
            if (!membership) {
                emitSocketError(
                    socket,
                    'disconnect:call',
                    'FORBIDDEN',
                    'You are not authorized to disconnect this room or peer.'
                );
                return;
            }

            const removedMatch = removeMatchByRoom(room);
            if (!removedMatch) {
                // Idempotent: match already removed
                return;
            }
            leaveMatchRoom(io, removedMatch);

            console.log(
                `Disconnect call: ${authUser.email}, remote: ${membership.peer?.socketId}, room: ${room}, isReload: ${isReload}, isStop: ${isStop}`
            );

            removeQueueEntryOwnedBy(authUser.email, socket.id);

            if (membership.peerSocket) {
                if (isReload) {
                    io.to(membership.peerSocket.id).emit('user:disconnected:auto_skip', {
                        message: 'Other user refreshed their page',
                        room,
                        reason: 'reload',
                    });
                } else if (isStop) {
                    io.to(membership.peerSocket.id).emit('user:disconnected:auto_skip', {
                        message: 'Other user stopped the call',
                        room,
                        reason: 'stop',
                    });
                } else {
                    io.to(membership.peerSocket.id).emit('user:disconnected:auto_skip', {
                        message: 'Other user disconnected unexpectedly',
                        room,
                        reason: 'disconnect',
                    });
                }
            }

            socket.emit('disconnect:call');
        } catch (error) {
            console.log('Disconnect call error in backend', error);
        }
    });
}
