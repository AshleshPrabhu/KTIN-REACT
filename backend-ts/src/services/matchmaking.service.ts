import { QueueUser } from '../types/matchmaking.types';

const userQueue: QueueUser[] = [];

const emailToSocketIdMap = new Map<string, string>();
const socketidToEmailMap = new Map<string, string>();

export function getQueue(): QueueUser[] {
    return userQueue;
}

export function getQueueUserAt(index: number): QueueUser {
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
    emailToSocketIdMap.set(email, socketId);
    socketidToEmailMap.set(socketId, email);
}

export function removeMappingByEmail(email: string): string | undefined {
    const existingSocketId = emailToSocketIdMap.get(email);
    if (existingSocketId) {
        emailToSocketIdMap.delete(email);
        socketidToEmailMap.delete(existingSocketId);
    }
    return existingSocketId;
}

export function removeMappingBySocketId(socketId: string): string | undefined {
    const email = socketidToEmailMap.get(socketId);
    if (email) {
        emailToSocketIdMap.delete(email);
        socketidToEmailMap.delete(socketId);
    }
    return email;
}

export function findQueueIndexByEmail(email: string | undefined): number {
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
    userQueue[index] = { email, socketId };
}

export function removeFromQueueAt(index: number): void {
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

export function removeFromQueueBySocketId(socketId: string): boolean {
    const index = findQueueIndexBySocketId(socketId);
    if (index !== -1) {
        userQueue.splice(index, 1);
        return true;
    }
    return false;
}
