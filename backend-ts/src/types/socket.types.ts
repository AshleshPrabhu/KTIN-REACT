export interface AuthenticatedSocketData {
    userId: string;
    email: string;
    name: string;
}

export type SocketErrorCode = 'INVALID_PAYLOAD' | 'UNAUTHORIZED' | 'FORBIDDEN';

export interface SocketErrorEventPayload {
    event: string;
    code: SocketErrorCode;
    message: string;
}

export type SdpType = 'offer' | 'answer' | 'pranswer' | 'rollback';

export interface SanitizedSdpPayload {
    type: SdpType;
    sdp?: string;
}

export interface SanitizedIceCandidatePayload {
    candidate: string;
    sdpMid?: string | null;
    sdpMLineIndex?: number | null;
    usernameFragment?: string | null;
}

export interface SanitizedChatMessagePayload {
    text: string;
    time: string;
    sender: 'remote';
}

export interface SocketErrorPayload {
    message?: string;
}

export interface CallOfferPayload {
    to: string;
    offer: SanitizedSdpPayload;
    sessionId?: string;
}

export interface CallAnswerPayload {
    to: string;
    ans: SanitizedSdpPayload;
    sessionId?: string;
}

export interface TargetSocketPayload {
    to: string;
    sessionId?: string;
}

export interface IceCandidatePayload {
    candidate: SanitizedIceCandidatePayload;
    to: string;
    sessionId?: string;
}

export interface MessageSendPayload {
    to: string;
    message: {
        text: string;
        time?: string;
    };
}

export interface MediaPermissionDeniedPayload {
    to?: string;
    room: string;
    sessionId?: string;
}

export interface SkipPayload {
    to?: string;
    room: string;
    sessionId?: string;
}

export interface LeaveRoomPayload {
    room: string;
}

export interface BrowserClosingPayload {
    user?: string;
    remote?: string;
    room: string;
}

export interface DisconnectCallPayload {
    user?: string;
    remote?: string;
    room: string;
    isReload?: boolean;
    isStop?: boolean;
}
