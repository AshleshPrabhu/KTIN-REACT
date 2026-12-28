export type Message = {
    text: string;
    time: string;
    sender: 'user' | 'remote';
};

export interface User {
    id: string;
    name: string;
    email: string;
}

export interface RemoteUser {
    id: string;
    email: string;
}

export interface PairFoundPayload {
    id: string;
    email: string;
    room: string;
    num: number;
}

export interface PairWaitingPayload {
    email: string;
}

export interface UserAddedPayload {
    email: string;
    socketId: string;
}

export interface RoomJoinSuccessPayload {
    message: string;
    participants: string[];
    num: number;
    remoteUser: RemoteUser;
    room: string;
}

export interface IncomingCallPayload {
    id: string;
    offer: RTCSessionDescriptionInit;
    email: string;
    sessionId?: string;
}

export interface CallAcceptedPayload {
    id: string;
    ans: RTCSessionDescriptionInit;
    email: string;
    sessionId?: string;
}

export interface NegotiationNeededPayload {
    id: string;
    offer: RTCSessionDescriptionInit;
    email: string;
    sessionId?: string;
}

export interface NegotiationFinalPayload {
    ans: RTCSessionDescriptionInit;
    sessionId?: string;
}

export interface IceCandidateEventPayload {
    candidate: RTCIceCandidateInit;
    sessionId?: string;
}

export interface MessageReceivePayload {
    message: Message;
}

export interface SkipEventPayload {
    room: string;
    sessionId?: string;
}

export interface MediaPermissionDeniedRemotePayload {
    message: string;
    room: string;
    sessionId?: string;
}

export interface AutoSkipPayload {
    message: string;
    room: string;
    reason: string;
}

const DEFAULT_MESSAGES: readonly Message[] = [
    { text: 'Hey! How are you?', time: '10:30 AM', sender: 'remote' },
    {
        text: "I'm good, thanks! Ready for the chat?",
        time: '10:31 AM',
        sender: 'user',
    },
    { text: "Yes, let's start!", time: '10:31 AM', sender: 'remote' },
    {
        text: 'Great! I have some ideas to discuss',
        time: '10:32 AM',
        sender: 'user',
    },
];

export function getDefaultMessages(): Message[] {
    return DEFAULT_MESSAGES.map((msg) => ({ ...msg }));
}
