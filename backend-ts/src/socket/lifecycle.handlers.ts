import { Server, Socket } from 'socket.io';
import {
    BrowserClosingPayload,
    DisconnectCallPayload,
    LeaveRoomPayload,
    MediaPermissionDeniedPayload,
    SkipPayload,
    SocketErrorPayload,
    TargetSocketPayload,
} from '../types/socket.types';
import {
    findQueueIndexByEmail,
    getEmailBySocketId,
    removeFromQueueByEmail,
} from '../services/matchmaking.service';
import {
    cleanupSocketOnDisconnect,
    cleanupSocketOnError,
} from '../services/socket-cleanup.service';

export function registerLifecycleHandlers(io: Server, socket: Socket): void {
    socket.on('error', (err: SocketErrorPayload) => {
        try {
            console.error(`Socket Error: ${err.message}`);
            cleanupSocketOnError(socket.id);
        } catch {
            console.log('error occured');
        }
    });

    socket.on('media:permission:denied', ({ to, room }: MediaPermissionDeniedPayload) => {
        try {
            console.log('Media permission denied, notifying remote user');

            if (to) {
                io.to(to).emit('media:permission:denied:remote', {
                    message: 'Other user denied camera/microphone access',
                    room,
                });
            }

            if (room) {
                socket.leave(room);
            }

            const userEmail = getEmailBySocketId(socket.id);
            if (userEmail && removeFromQueueByEmail(userEmail)) {
                console.log(`Removed ${userEmail} from queue due to permission denial`);
            }
        } catch (error) {
            console.error('Error in media permission denied handler:', error);
        }
    });

    socket.on('skip', ({ to, room }: SkipPayload) => {
        console.log('Skip call received for:', to, 'in room:', room);

        try {
            const userEmail = getEmailBySocketId(socket.id);
            const remoteEmail = to ? getEmailBySocketId(to) : undefined;

            console.log('User emails:', userEmail, remoteEmail);

            const currentUserIndex = findQueueIndexByEmail(userEmail);
            const remoteUserIndex = findQueueIndexByEmail(remoteEmail);

            console.log('Queue indices:', currentUserIndex, remoteUserIndex);
            if (currentUserIndex === -1 && remoteUserIndex === -1) {
                socket.emit('skip', { room });

                if (to) {
                    io.to(to).emit('skip', { room });
                    console.log('Skip event sent to both users');
                } else {
                    console.log('Remote socket ID not found');
                }
            } else {
                console.log('One or both users still in queue, handling differently');
                socket.emit('skip', { room });
                if (to) {
                    io.to(to).emit('skip', { room });
                }
            }
        } catch (error) {
            console.error('Error in skip handler:', error);
            socket.emit('error:call');
            if (to) {
                io.to(to).emit('error:call');
            }
        }
    });

    socket.on('leave:room', ({ room }: LeaveRoomPayload) => {
        socket.leave(room);
    });

    socket.on('error:call', async ({ to }: TargetSocketPayload) => {
        socket.emit('error:call');
        if (to) {
            io.to(to).emit('error:call');
        }
    });

    socket.on('browser:closing', ({ user, remote, room }: BrowserClosingPayload) => {
        try {
            console.log(`Browser closing for user: ${user}, remote: ${remote}, room: ${room}`);

            if (removeFromQueueByEmail(user)) {
                console.log(`Removed ${user} from queue due to browser close`);
            }

            if (remote) {
                io.to(remote).emit('user:disconnected:auto_skip', {
                    message: 'Other user closed their browser',
                    room,
                    reason: 'browser_close',
                });
                console.log(`Notified ${remote} about browser close`);
            }

            socket.leave(room);
        } catch (error) {
            console.log('Browser closing handler error:', error);
        }
    });

    socket.on('disconnect', (reason) => {
        try {
            console.log(`Socket Disconnected: ${socket.id}, Reason: ${reason}`);
            cleanupSocketOnDisconnect(socket, reason);
        } catch (error) {
            console.log('Error during disconnect cleanup:', error);
        }
    });

    socket.on(
        'disconnect:call',
        ({ user, remote, room, isReload = false, isStop = false }: DisconnectCallPayload) => {
            try {
                console.log(
                    `Disconnect call: ${user}, remote: ${remote}, room: ${room}, isReload: ${isReload}, isStop: ${isStop}`
                );

                removeFromQueueByEmail(user);

                if (remote) {
                    if (isReload) {
                        io.to(remote).emit('user:disconnected:auto_skip', {
                            message: 'Other user refreshed their page',
                            room,
                            reason: 'reload',
                        });
                    } else if (isStop) {
                        io.to(remote).emit('user:disconnected:auto_skip', {
                            message: 'Other user stopped the call',
                            room,
                            reason: 'stop',
                        });
                    } else {
                        io.to(remote).emit('user:disconnected:auto_skip', {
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
        }
    );
}
