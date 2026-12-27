export interface SocketErrorPayload {
    message?: string;
}

export interface CallOfferPayload {
    to: string;
    offer: unknown;
}

export interface CallAnswerPayload {
    to: string;
    ans: unknown;
}

export interface TargetSocketPayload {
    to: string;
}

export interface IceCandidatePayload {
    candidate: unknown;
    to: string;
}

export interface MessageSendPayload {
    to: string;
    message: unknown;
}

export interface MediaPermissionDeniedPayload {
    to?: string;
    room?: string;
}

export interface SkipPayload {
    to?: string;
    room: string;
}

export interface LeaveRoomPayload {
    room: string;
}

export interface BrowserClosingPayload {
    user: string;
    remote?: string;
    room: string;
}

export interface DisconnectCallPayload {
    user: string;
    remote?: string;
    room: string;
    isReload?: boolean;
    isStop?: boolean;
}
