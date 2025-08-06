import dotenv from 'dotenv';
import http from 'http';
import { app } from './app';
import { Server } from 'socket.io';
dotenv.config({ path: './.env' });

interface QueueUser {
    email: string;
    socketId: string;
}

const userQueue: QueueUser[] = [];

const emailToSocketIdMap = new Map<string, string>();
const socketidToEmailMap = new Map<string, string>();

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: ['https://ktin-react.vercel.app', 'http://localhost:5173'],
        credentials: true,
        methods: ['GET', 'POST'],
    },
});

function generateRandomString(length = 15) {
    const characters =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+[]{}|;:,.<>?';
    let result = '';
    for (let i = 0; i < length; i++) {
        const randomIndex = Math.floor(Math.random() * characters.length);
        result += characters[randomIndex];
    }
    return result;
}

io.on('connection', (socket) => {
    console.log(`Socket Connected: ${socket.id}`);

    socket.on('error', (err: any) => {
        try {
            console.error(`Socket Error: ${err.message}`);
            const email = socketidToEmailMap.get(socket.id);
            if (email) {
                emailToSocketIdMap.delete(email);
                socketidToEmailMap.delete(socket.id);
            }
            userQueue.splice(
                userQueue.findIndex((job: QueueUser) => job.socketId === socket.id),
                1
            );
        } catch (error) {
            console.log('error occured');
        }
    });

    socket.on('add:queue', async (data: any) => {
        try {
            const { email } = data;

            if (emailToSocketIdMap.has(email)) {
                const existingSocketId = emailToSocketIdMap.get(email);

                if (existingSocketId) {
                    emailToSocketIdMap.delete(email);
                    socketidToEmailMap.delete(existingSocketId);
                    io.to(existingSocketId).emit('user:removed', { email });
                }
            }

            const existingJobIndex = userQueue.findIndex((job: QueueUser) => job.email === email);

            if (existingJobIndex !== -1) {
                userQueue[existingJobIndex] = { email, socketId: socket.id };
                emailToSocketIdMap.set(email, socket.id);
                socketidToEmailMap.set(socket.id, email);
                socket.emit('user:updated', { email, socketId: socket.id });
            } else {
                emailToSocketIdMap.set(email, socket.id);
                socketidToEmailMap.set(socket.id, email);
                userQueue.push({ email, socketId: socket.id });
                socket.emit('user:added', { email, socketId: socket.id });
            }
        } catch (error) {
            console.log('add queue error in backend', error);
        }
    });
    // Add this in your backend-ts/src/index.ts after existing socket events
socket.on('stop:waiting', async (data: any) => {
    try {
        const { email } = data;
        console.log('Stop waiting request received for:', email);
        
        // Remove user from queue
        const userIndex = userQueue.findIndex((job: QueueUser) => job.email === email);
        if (userIndex !== -1) {
            userQueue.splice(userIndex, 1);
            console.log(`Removed ${email} from queue - user stopped waiting`);
        }
        
        // Clean up socket mappings
        const socketId = emailToSocketIdMap.get(email);
        if (socketId) {
            emailToSocketIdMap.delete(email);
            socketidToEmailMap.delete(socketId);
        }
        
        socket.emit('waiting:stopped', { 
            message: 'Successfully stopped waiting for pair',
            email 
        });
        
    } catch (error) {
        console.error('Error in stop:waiting event:', error);
        socket.emit('error:stop', { error: 'Failed to stop waiting' });
    }
});

    socket.on('find:pair', async (data: any) => {
        try {
            const { email } = data;
            console.log('Find pair request received for:', email);
            console.log('Current Queue:', userQueue);

            const currentUserIndex = userQueue.findIndex((job: QueueUser) => job.email === email);
            if (currentUserIndex === -1) {
                console.log(`${email} is already paired or not in the queue.`);
            }

            const pairIndex = userQueue.findIndex((job: QueueUser) => job.email !== email);

            if (pairIndex !== -1) {
                const pair = userQueue[pairIndex];
                const room = generateRandomString();
                const randomPick = Math.random() < 0.5 ? 0 : 1;

                userQueue.splice(currentUserIndex, 1);
                userQueue.splice(pairIndex > currentUserIndex ? pairIndex - 1 : pairIndex, 1);

                io.to(pair.socketId).emit('pair:found', {
                    email,
                    id: socket.id,
                    room,
                    num: randomPick === 1 ? 0 : 1,
                });

                io.to(socket.id).emit('pair:found', {
                    email: pair.email,
                    id: pair.socketId,
                    room,
                    num: randomPick,
                });

                console.log(`Paired ${email} with ${pair.email}`);
            } else {
                console.log(`No pair found for ${email}, keeping in queue.`);
                socket.emit('pair:waiting', {
                    message: 'Waiting for a pair...',
                    email,
                });
            }
        } catch (error) {
            console.error('Error in find:pair event:', error);
            socket.emit('pair:error', { error: 'Internal server error.' });
        }
    });

    socket.on('room:join', (data: any) => {
        try {
            const { room, email, peerEmail, num, remoteUser } = data;
            socket.join(room);
            socket.emit('room:join:success', {
                message: `${email} and ${peerEmail} have joined room ${room}`,
                participants: [email, peerEmail],
                num,
                remoteUser,
                room,
            });
            io.to(room).emit('user:joined', {
                message: `${email} and ${peerEmail} have joined room ${room}`,
                participants: [email, peerEmail],
                num,
                remoteUser,
                room,
            });
        } catch (error) {
            console.log('room join error', error);
        }
    });

    socket.on('user:call', ({ to, offer }: any) => {
        try {
            io.to(to).emit('incomming:call', {
                id: socket.id,
                offer,
                email: socketidToEmailMap.get(socket.id),
            });
        } catch (error) {
            console.log('user call error in backend', error);
        }
    });

    socket.on('call:accepted', ({ to, ans }: any) => {
        try {
            io.to(to).emit('call:accepted', {
                id: socket.id,
                ans,
                email: socketidToEmailMap.get(socket.id),
            });
            io.to(socket.id).emit('call:accepted:urs', {
                id: socket.id,
            });
        } catch (error) {
            console.log('call accept error in backend', error);
        }
    });

    socket.on('peer:negotiation:needed', ({ to, offer }: any) => {
        try {
            io.to(to).emit('peer:negotiation:needed', {
                id: socket.id,
                offer,
                email: socketidToEmailMap.get(socket.id),
            });
        } catch (error) {
            console.log('peer negotiation error in backend', error);
        }
    });

    socket.on('peer:negotiation:done', ({ to, ans }: any) => {
        try {
            io.to(to).emit('peer:negotiation:final', {
                id: socket.id,
                ans,
                email: socketidToEmailMap.get(socket.id),
            });
        } catch (error) {
            console.log('peer nego done error in backend', error);
        }
    });

    socket.on('media:permission:denied', ({ to, room }: any) => {
        try {
            console.log('Media permission denied, notifying remote user');
            
            if (to) {
                io.to(to).emit('media:permission:denied:remote', {
                    message: 'Other user denied camera/microphone access',
                    room
                });
            }
            
            if (room) {
                socket.leave(room);
            }
            
            const userEmail = socketidToEmailMap.get(socket.id);
            if (userEmail) {
                const userIndex = userQueue.findIndex((job: QueueUser) => job.email === userEmail);
                if (userIndex !== -1) {
                    userQueue.splice(userIndex, 1);
                    console.log(`Removed ${userEmail} from queue due to permission denial`);
                }
            }
            
        } catch (error) {
            console.error('Error in media permission denied handler:', error);
        }
    });

    socket.on('peer:negotiation:final:done', ({ to }: any) => {
        try {
            io.to(to).emit('peer:negotiation:final:done', {
                id: socket.id,
                email: socketidToEmailMap.get(socket.id),
            });
        } catch (error) {
            console.log('peer nego final error in backend ', error);
        }
    });

    socket.on('typing', ({ to }: any) => {
        if (to) {
            io.to(to).emit('typing');
        } else {
        }
    });

    socket.on('notTyping', ({ to }: any) => {
        if (to) {
            io.to(to).emit('notTyping');
        }
    });

    socket.on('message:send', ({ to, message }: any) => {
        try {
            io.to(to).emit('message:receive', {
                message,
            });
        } catch (error) {
            console.log('send message error in backend', error);
        }
    });

    socket.on('ice-candidate', ({ candidate, to }: any) => {
        try {
            socket.to(to).emit('ice-candidate', { candidate });
        } catch (error) {
            console.log('ice candidate error in backend', error);
        }
    });

    socket.on('skip', ({ to, room }: any) => {
        console.log('Skip call received for:', to, 'in room:', room);

        try {
            const userEmail = socketidToEmailMap.get(socket.id);
            const remoteEmail = socketidToEmailMap.get(to);

            console.log('User emails:', userEmail, remoteEmail);

            const currentUserIndex = userQueue.findIndex(
                (job: QueueUser) => job.email === userEmail
            );
            const remoteUserIndex = userQueue.findIndex(
                (job: QueueUser) => job.email === remoteEmail
            );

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

    socket.on('leave:room', ({ room }: any) => {
        socket.leave(room);
    });

    socket.on('error:call', async ({ to }: any) => {
        socket.emit('error:call');
        if (to) {
            io.to(to).emit('error:call');
        } else {
        }
    });

    socket.on('browser:closing', ({ user, remote, room }: any) => {
        try {
            console.log(`Browser closing for user: ${user}, remote: ${remote}, room: ${room}`);

            const index = userQueue.findIndex((u: QueueUser) => u.email === user);
            if (index !== -1) {
                userQueue.splice(index, 1);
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
            const email = socketidToEmailMap.get(socket.id);

            if (email) {
                const rooms = [...socket.rooms];
                const room = rooms.find((r) => r !== socket.id);

                if (room) {
                    console.log(
                        `User ${email} disconnected from room ${room}, triggering auto-skip for other user`
                    );
                    socket.to(room).emit('user:disconnected:auto_skip', {
                        email,
                        socketId: socket.id,
                        reason: reason || 'disconnect',
                        room,
                    });
                }

                emailToSocketIdMap.delete(email);
                socketidToEmailMap.delete(socket.id);

                const queueIndex = userQueue.findIndex(
                    (job: QueueUser) => job.socketId === socket.id
                );
                if (queueIndex !== -1) {
                    userQueue.splice(queueIndex, 1);
                    console.log(`Removed ${email} from queue due to disconnect`);
                }
            }
        } catch (error) {
            console.log('Error during disconnect cleanup:', error);
        }
    });

    socket.on(
        'disconnect:call',
        ({ user, remote, room, isReload = false, isStop = false }: any) => {
            try {
                console.log(
                    `Disconnect call: ${user}, remote: ${remote}, room: ${room}, isReload: ${isReload}, isStop: ${isStop}`
                );

                const index = userQueue.findIndex((u: QueueUser) => u.email === user);
                if (index !== -1) {
                    userQueue.splice(index, 1);
                }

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
});

server.listen(process.env.PORT || 3000, () => {
    console.log(`Server is running at port ${process.env.PORT || 8000}`);
});
