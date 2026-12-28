import { Server, Socket } from 'socket.io';
import { QueueUser } from '../types/matchmaking.types';
import { getAuthenticatedUser } from '../socket/socketAuth.middleware';

export interface MatchMember {
    socketId: string;
    userId: string;
    email: string;
    num: 0 | 1;
}

export interface MatchRecord {
    room: string;
    members: Map<string, MatchMember>;
    joinedSockets: Set<string>;
}

export interface AuthorizedPeerContext {
    room: string;
    caller: MatchMember;
    peer: MatchMember;
    targetSocket: Socket;
}

export interface MatchMembershipContext {
    match: MatchRecord;
    caller: MatchMember;
    peer: MatchMember | undefined;
    peerSocket: Socket | undefined;
}

const userQueue: QueueUser[] = [];

const emailToSocketIdMap = new Map<string, string>();
const socketidToEmailMap = new Map<string, string>();

const matchesByRoom = new Map<string, MatchRecord>();
const activeRoomBySocketId = new Map<string, string>();

export function getQueue(): QueueUser[] {
    return userQueue;
}

export function getQueueUserAt(index: number): QueueUser | undefined {
    if (index < 0 || index >= userQueue.length) {
        return undefined;
    }
    return userQueue[index];
}

export function hasEmailMapping(email: string): boolean {
    return emailToSocketIdMap.has(email);
}

export function getSocketIdByEmail(email: string): string | undefined {
    return emailToSocketIdMap.get(email);
}

export function getEmailBySocketId(socketId: string): string | undefined {
    return socketidToEmailMap.get(socketId);
}

export function setSocketMapping(email: string, socketId: string): void {
    const previousSocketId = emailToSocketIdMap.get(email);
    if (previousSocketId && previousSocketId !== socketId) {
        socketidToEmailMap.delete(previousSocketId);
    }

    const previousEmail = socketidToEmailMap.get(socketId);
    if (previousEmail && previousEmail !== email) {
        emailToSocketIdMap.delete(previousEmail);
    }

    emailToSocketIdMap.set(email, socketId);
    socketidToEmailMap.set(socketId, email);
}

export function removeMappingByEmail(email: string): string | undefined {
    const existingSocketId = emailToSocketIdMap.get(email);
    if (existingSocketId) {
        emailToSocketIdMap.delete(email);
        if (socketidToEmailMap.get(existingSocketId) === email) {
            socketidToEmailMap.delete(existingSocketId);
        }
    }
    return existingSocketId;
}

export function removeMappingIfOwnedBy(email: string, socketId: string): boolean {
    if (emailToSocketIdMap.get(email) !== socketId) {
        return false;
    }
    emailToSocketIdMap.delete(email);
    if (socketidToEmailMap.get(socketId) === email) {
        socketidToEmailMap.delete(socketId);
    }
    return true;
}

export function removeMappingBySocketId(socketId: string): string | undefined {
    const email = socketidToEmailMap.get(socketId);
    if (email) {
        socketidToEmailMap.delete(socketId);
        if (emailToSocketIdMap.get(email) === socketId) {
            emailToSocketIdMap.delete(email);
        }
    }
    return email;
}

export function findQueueIndexByEmail(email: string | undefined): number {
    if (!email) return -1;
    return userQueue.findIndex((job: QueueUser) => job.email === email);
}

export function findQueueIndexBySocketId(socketId: string): number {
    return userQueue.findIndex((job: QueueUser) => job.socketId === socketId);
}

export function findPairIndex(email: string): number {
    return userQueue.findIndex((job: QueueUser) => job.email !== email);
}

export function addToQueue(email: string, socketId: string): void {
    userQueue.push({ email, socketId });
}

export function updateQueueUser(index: number, email: string, socketId: string): void {
    if (index < 0 || index >= userQueue.length) return;
    userQueue[index] = { email, socketId };
}

export function removeFromQueueAt(index: number): void {
    if (index < 0 || index >= userQueue.length) return;
    userQueue.splice(index, 1);
}

export function removeFromQueueByEmail(email: string): boolean {
    const index = findQueueIndexByEmail(email);
    if (index !== -1) {
        userQueue.splice(index, 1);
        return true;
    }
    return false;
}

export function removeQueueEntryOwnedBy(email: string, socketId: string): boolean {
    const index = userQueue.findIndex(
        (job: QueueUser) => job.email === email && job.socketId === socketId
    );
    if (index !== -1) {
        userQueue.splice(index, 1);
        return true;
    }
    return false;
}

export function removeFromQueueBySocketId(socketId: string): boolean {
    const index = findQueueIndexBySocketId(socketId);
    if (index !== -1) {
        userQueue.splice(index, 1);
        return true;
    }
    return false;
}

export function createMatch(room: string, first: MatchMember, second: MatchMember): MatchRecord {
    removeMatchBySocketId(first.socketId);
    removeMatchBySocketId(second.socketId);

    const members = new Map<string, MatchMember>([
        [first.socketId, first],
        [second.socketId, second],
    ]);

    const match: MatchRecord = {
        room,
        members,
        joinedSockets: new Set<string>(),
    };

    matchesByRoom.set(room, match);
    activeRoomBySocketId.set(first.socketId, room);
    activeRoomBySocketId.set(second.socketId, room);

    return match;
}

export function getMatchByRoom(room: string): MatchRecord | undefined {
    return matchesByRoom.get(room);
}

export function getActiveRoomBySocketId(socketId: string): string | undefined {
    return activeRoomBySocketId.get(socketId);
}

export function getMatchBySocketId(socketId: string): MatchRecord | undefined {
    const room = activeRoomBySocketId.get(socketId);
    if (!room) return undefined;
    return matchesByRoom.get(room);
}

export function getMatchMember(room: string, socketId: string): MatchMember | undefined {
    return matchesByRoom.get(room)?.members.get(socketId);
}

export function getPeerMember(room: string, socketId: string): MatchMember | undefined {
    const match = matchesByRoom.get(room);
    if (!match || !match.members.has(socketId)) {
        return undefined;
    }
    for (const member of match.members.values()) {
        if (member.socketId !== socketId) {
            return member;
        }
    }
    return undefined;
}

export function markSocketJoinedRoom(room: string, socketId: string): boolean {
    const match = matchesByRoom.get(room);
    if (!match || !match.members.has(socketId)) {
        return false;
    }
    match.joinedSockets.add(socketId);
    return true;
}

export function markSocketLeftRoom(room: string, socketId: string): boolean {
    const match = matchesByRoom.get(room);
    if (!match || !match.members.has(socketId)) {
        return false;
    }
    match.joinedSockets.delete(socketId);
    if (match.joinedSockets.size === 0) {
        removeMatchByRoom(room);
    }
    return true;
}

export function removeMatchByRoom(room: string): MatchRecord | undefined {
    const match = matchesByRoom.get(room);
    if (!match) return undefined;

    matchesByRoom.delete(room);
    for (const member of match.members.values()) {
        if (activeRoomBySocketId.get(member.socketId) === room) {
            activeRoomBySocketId.delete(member.socketId);
        }
    }
    return match;
}

export function removeMatchBySocketId(
    socketId: string
): { match: MatchRecord; peer: MatchMember | undefined } | undefined {
    const room = activeRoomBySocketId.get(socketId);
    if (!room) return undefined;

    const peer = getPeerMember(room, socketId);
    const match = removeMatchByRoom(room);
    if (!match) return undefined;

    return { match, peer };
}

export function verifyMatchMembership(
    io: Server,
    socket: Socket,
    room: string,
    options: { expectedPeerSocketId?: string; requireJoined?: boolean } = {}
): MatchMembershipContext | null {
    const authUser = getAuthenticatedUser(socket);
    if (!authUser) return null;

    const match = matchesByRoom.get(room);
    if (!match) return null;

    const caller = match.members.get(socket.id);
    if (!caller || caller.userId !== authUser.userId || caller.email !== authUser.email) {
        return null;
    }

    if (options.requireJoined && (!match.joinedSockets.has(socket.id) || !socket.rooms.has(room))) {
        return null;
    }

    const peer = getPeerMember(room, socket.id);

    if (options.expectedPeerSocketId !== undefined) {
        if (
            !peer ||
            options.expectedPeerSocketId === socket.id ||
            peer.socketId !== options.expectedPeerSocketId
        ) {
            return null;
        }
    }

    let peerSocket: Socket | undefined;
    if (peer) {
        const candidateSocket = io.sockets.sockets.get(peer.socketId);
        if (candidateSocket) {
            const candidateUser = getAuthenticatedUser(candidateSocket);
            if (
                candidateUser &&
                candidateUser.userId === peer.userId &&
                candidateUser.email === peer.email &&
                activeRoomBySocketId.get(peer.socketId) === room
            ) {
                peerSocket = candidateSocket;
            }
        }
    }

    return { match, caller, peer, peerSocket };
}

export function verifyAuthorizedPeer(
    io: Server,
    socket: Socket,
    targetSocketId: string
): AuthorizedPeerContext | null {
    if (targetSocketId === socket.id) {
        return null;
    }

    const room = activeRoomBySocketId.get(socket.id);
    if (!room) {
        return null;
    }

    const context = verifyMatchMembership(io, socket, room, {
        expectedPeerSocketId: targetSocketId,
        requireJoined: true,
    });

    if (!context || !context.peer || !context.peerSocket) {
        return null;
    }

    if (
        !context.match.joinedSockets.has(targetSocketId) ||
        !context.peerSocket.rooms.has(room)
    ) {
        return null;
    }

    return {
        room,
        caller: context.caller,
        peer: context.peer,
        targetSocket: context.peerSocket,
    };
}
