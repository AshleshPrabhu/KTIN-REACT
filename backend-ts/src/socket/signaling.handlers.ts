import { Server, Socket } from 'socket.io';
import {
    CallAnswerPayload,
    CallOfferPayload,
    IceCandidatePayload,
    TargetSocketPayload,
} from '../types/socket.types';
import { getEmailBySocketId } from '../services/matchmaking.service';

export function registerSignalingHandlers(io: Server, socket: Socket): void {
    socket.on('user:call', ({ to, offer }: CallOfferPayload) => {
        try {
            io.to(to).emit('incomming:call', {
                id: socket.id,
                offer,
                email: getEmailBySocketId(socket.id),
            });
        } catch (error) {
            console.log('user call error in backend', error);
        }
    });

    socket.on('call:accepted', ({ to, ans }: CallAnswerPayload) => {
        try {
            io.to(to).emit('call:accepted', {
                id: socket.id,
                ans,
                email: getEmailBySocketId(socket.id),
            });
            io.to(socket.id).emit('call:accepted:urs', {
                id: socket.id,
            });
        } catch (error) {
            console.log('call accept error in backend', error);
        }
    });

    socket.on('peer:negotiation:needed', ({ to, offer }: CallOfferPayload) => {
        try {
            io.to(to).emit('peer:negotiation:needed', {
                id: socket.id,
                offer,
                email: getEmailBySocketId(socket.id),
            });
        } catch (error) {
            console.log('peer negotiation error in backend', error);
        }
    });

    socket.on('peer:negotiation:done', ({ to, ans }: CallAnswerPayload) => {
        try {
            io.to(to).emit('peer:negotiation:final', {
                id: socket.id,
                ans,
                email: getEmailBySocketId(socket.id),
            });
        } catch (error) {
            console.log('peer nego done error in backend', error);
        }
    });

    socket.on('peer:negotiation:final:done', ({ to }: TargetSocketPayload) => {
        try {
            io.to(to).emit('peer:negotiation:final:done', {
                id: socket.id,
                email: getEmailBySocketId(socket.id),
            });
        } catch (error) {
            console.log('peer nego final error in backend ', error);
        }
    });

    socket.on('ice-candidate', ({ candidate, to }: IceCandidatePayload) => {
        try {
            socket.to(to).emit('ice-candidate', { candidate });
        } catch (error) {
            console.log('ice candidate error in backend', error);
        }
    });
}
