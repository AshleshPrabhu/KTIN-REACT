import { Server, Socket } from 'socket.io';
import {
    getEmailBySocketId,
    getVerifiedPeerSocket,
    leaveMatchRoom,
    removeFromQueueBySocketId,
    removeMappingBySocketId,
    removeMatchBySocketId,
} from './matchmaking.service';

export function cleanupSocketOnError(socketId: string, io?: Server): void {
    const removedMatch = removeMatchBySocketId(socketId);
    if (removedMatch) {
        leaveMatchRoom(io, removedMatch.match);
    }
    removeMappingBySocketId(socketId);
    removeFromQueueBySocketId(socketId);
}

export function cleanupSocketOnDisconnect(socket: Socket, reason: string, io?: Server): void {
    // Idempotent: removeMatchBySocketId returns undefined if socket has no active match
    const removedMatch = removeMatchBySocketId(socket.id);
    const email =
        removedMatch?.match.members.get(socket.id)?.email ??
        getEmailBySocketId(socket.id) ??
        (socket.data as { email?: string })?.email;

    if (removedMatch) {
        leaveMatchRoom(io, removedMatch.match);

        // Safe: socket.leave is idempotent
        if (socket.connected && socket.rooms) {
            socket.leave(removedMatch.match.room);
        }

        if (removedMatch.peer && removedMatch.peer.socketId !== socket.id) {
            const payload = {
                email: email ?? '',
                socketId: socket.id,
                reason: reason || 'disconnect',
                room: removedMatch.match.room,
            };

            if (io) {
                const peerSocket = getVerifiedPeerSocket(io, removedMatch.peer);
                if (peerSocket) {
                    console.log(
                        `User ${email ?? socket.id} disconnected from room ${removedMatch.match.room}, triggering auto-skip for other user`
                    );
                    io.to(peerSocket.id).emit('user:disconnected:auto_skip', payload);
                }
            } else {
                console.log(
                    `User ${email ?? socket.id} disconnected from room ${removedMatch.match.room}, triggering auto-skip for other user`
                );
                socket.to(removedMatch.peer.socketId).emit('user:disconnected:auto_skip', payload);
            }
        }
    }

    // Idempotent: returns undefined if mapping doesn't exist
    removeMappingBySocketId(socket.id);

    // Idempotent: returns false if socket not in queue
    if (removeFromQueueBySocketId(socket.id)) {
        console.log(`Removed ${email ?? socket.id} from queue due to disconnect`);
    }
}
