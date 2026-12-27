export interface QueueUser {
    email: string;
    socketId: string;
}

export interface AddQueuePayload {
    email: string;
}

export interface StopWaitingPayload {
    email: string;
}

export interface FindPairPayload {
    email: string;
}

export interface RoomJoinPayload {
    room: string;
    email: string;
    peerEmail: string;
    num: number;
    remoteUser: unknown;
}
