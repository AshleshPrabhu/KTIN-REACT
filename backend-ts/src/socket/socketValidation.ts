import { Socket } from 'socket.io';
import {
    BrowserClosingPayload,
    CallAnswerPayload,
    CallOfferPayload,
    DisconnectCallPayload,
    IceCandidatePayload,
    LeaveRoomPayload,
    MediaPermissionDeniedPayload,
    MessageSendPayload,
    SanitizedChatMessagePayload,
    SanitizedIceCandidatePayload,
    SanitizedSdpPayload,
    SdpType,
    SkipPayload,
    SocketErrorCode,
    TargetSocketPayload,
} from '../types/socket.types';

export const MAX_CHAT_MESSAGE_LENGTH = 1000;
export const MAX_CHAT_TIME_LENGTH = 32;
export const MAX_EMAIL_LENGTH = 320;
export const MAX_ROOM_ID_LENGTH = 128;
export const MAX_SOCKET_ID_LENGTH = 128;
export const MAX_SDP_LENGTH = 64 * 1024;
export const MAX_ICE_CANDIDATE_LENGTH = 4096;
export const MAX_SDP_MID_LENGTH = 128;
export const MAX_USERNAME_FRAGMENT_LENGTH = 256;
export const MAX_SDP_MLINE_INDEX = 1024;

const VALID_SDP_TYPES = new Set<SdpType>(['offer', 'answer', 'pranswer', 'rollback']);
const WHITESPACE_REGEX = /\s/;

function hasControlChar(value: string): boolean {
    for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        if (code <= 0x1f || code === 0x7f) {
            return true;
        }
    }
    return false;
}

export type ValidationResult<T> =
    | { ok: true; value: T }
    | { ok: false; message: string };

export function emitSocketError(
    socket: Socket,
    event: string,
    code: SocketErrorCode,
    message: string
): void {
    socket.emit('socket:error', { event, code, message });
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
    }
    return Object.prototype.toString.call(value) === '[object Object]';
}

export function isValidSocketId(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.length > 0 &&
        value.length <= MAX_SOCKET_ID_LENGTH &&
        value.trim() === value &&
        !WHITESPACE_REGEX.test(value) &&
        !hasControlChar(value)
    );
}

export function isValidRoomId(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.length > 0 &&
        value.length <= MAX_ROOM_ID_LENGTH &&
        value.trim() === value &&
        !WHITESPACE_REGEX.test(value) &&
        !hasControlChar(value)
    );
}

function isValidOptionalEmailField(value: unknown): boolean {
    return value === undefined || (typeof value === 'string' && value.length <= MAX_EMAIL_LENGTH);
}

function validateOptionalSessionId(value: unknown): ValidationResult<string | undefined> {
    if (value === undefined) return { ok: true, value: undefined };
    if (
        typeof value !== 'string' ||
        value.length === 0 ||
        value.length > MAX_SOCKET_ID_LENGTH ||
        value.trim() !== value ||
        WHITESPACE_REGEX.test(value) ||
        hasControlChar(value)
    ) {
        return { ok: false, message: 'Invalid session id.' };
    }
    return { ok: true, value };
}

function validateSdp(
    value: unknown,
    expectedType: 'offer' | 'answer'
): ValidationResult<SanitizedSdpPayload> {
    if (!isPlainObject(value)) {
        return { ok: false, message: `Invalid ${expectedType} payload.` };
    }

    const { type, sdp } = value;
    if (typeof type !== 'string' || !VALID_SDP_TYPES.has(type as SdpType) || type !== expectedType) {
        return { ok: false, message: `SDP type must be "${expectedType}".` };
    }

    if (sdp !== undefined) {
        if (typeof sdp !== 'string' || sdp.length > MAX_SDP_LENGTH) {
            return { ok: false, message: `Invalid SDP content.` };
        }
        return {
            ok: true,
            value: { type: type as SdpType, sdp },
        };
    }

    return {
        ok: true,
        value: { type: type as SdpType },
    };
}

function validateIceCandidate(value: unknown): ValidationResult<SanitizedIceCandidatePayload> {
    if (!isPlainObject(value)) {
        return { ok: false, message: 'Invalid ICE candidate payload.' };
    }

    const { candidate, sdpMid, sdpMLineIndex, usernameFragment } = value;
    if (typeof candidate !== 'string' || candidate.length > MAX_ICE_CANDIDATE_LENGTH) {
        return { ok: false, message: 'Invalid ICE candidate string.' };
    }

    const sanitized: SanitizedIceCandidatePayload = { candidate };

    if (sdpMid !== undefined) {
        if (sdpMid !== null && (typeof sdpMid !== 'string' || sdpMid.length > MAX_SDP_MID_LENGTH)) {
            return { ok: false, message: 'Invalid sdpMid.' };
        }
        sanitized.sdpMid = sdpMid;
    }

    if (sdpMLineIndex !== undefined) {
        if (
            sdpMLineIndex !== null &&
            (typeof sdpMLineIndex !== 'number' ||
                !Number.isInteger(sdpMLineIndex) ||
                sdpMLineIndex < 0 ||
                sdpMLineIndex > MAX_SDP_MLINE_INDEX)
        ) {
            return { ok: false, message: 'Invalid sdpMLineIndex.' };
        }
        sanitized.sdpMLineIndex = sdpMLineIndex;
    }

    if (usernameFragment !== undefined) {
        if (
            usernameFragment !== null &&
            (typeof usernameFragment !== 'string' ||
                usernameFragment.length > MAX_USERNAME_FRAGMENT_LENGTH)
        ) {
            return { ok: false, message: 'Invalid usernameFragment.' };
        }
        sanitized.usernameFragment = usernameFragment;
    }

    return { ok: true, value: sanitized };
}

export function validateOptionalEmailPayload(data: unknown): ValidationResult<Record<string, never>> {
    if (data === undefined) {
        return { ok: true, value: {} };
    }
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidOptionalEmailField(data.email)) {
        return { ok: false, message: 'Invalid email field.' };
    }
    return { ok: true, value: {} };
}

export function validateRoomJoinPayload(data: unknown): ValidationResult<{ room: string }> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidRoomId(data.room)) {
        return { ok: false, message: 'Invalid room id.' };
    }
    if (!isValidOptionalEmailField(data.email) || !isValidOptionalEmailField(data.peerEmail)) {
        return { ok: false, message: 'Invalid email field.' };
    }
    if (data.num !== undefined && data.num !== 0 && data.num !== 1) {
        return { ok: false, message: 'Invalid participant role.' };
    }
    if (data.remoteUser !== undefined && data.remoteUser !== null && !isPlainObject(data.remoteUser)) {
        return { ok: false, message: 'Invalid remoteUser field.' };
    }
    return { ok: true, value: { room: data.room } };
}

export function validateCallOfferPayload(data: unknown): ValidationResult<CallOfferPayload> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidSocketId(data.to)) {
        return { ok: false, message: 'Invalid target socket id.' };
    }
    const offerResult = validateSdp(data.offer, 'offer');
    if (!offerResult.ok) {
        return offerResult;
    }
    const sessionResult = validateOptionalSessionId(data.sessionId);
    if (!sessionResult.ok) return sessionResult;
    return {
        ok: true,
        value: { to: data.to, offer: offerResult.value, sessionId: sessionResult.value },
    };
}

export function validateCallAnswerPayload(data: unknown): ValidationResult<CallAnswerPayload> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidSocketId(data.to)) {
        return { ok: false, message: 'Invalid target socket id.' };
    }
    const ansResult = validateSdp(data.ans, 'answer');
    if (!ansResult.ok) {
        return ansResult;
    }
    const sessionResult = validateOptionalSessionId(data.sessionId);
    if (!sessionResult.ok) return sessionResult;
    return { ok: true, value: { to: data.to, ans: ansResult.value, sessionId: sessionResult.value } };
}

export function validateIceCandidatePayload(data: unknown): ValidationResult<IceCandidatePayload> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidSocketId(data.to)) {
        return { ok: false, message: 'Invalid target socket id.' };
    }
    const candidateResult = validateIceCandidate(data.candidate);
    if (!candidateResult.ok) {
        return candidateResult;
    }
    const sessionResult = validateOptionalSessionId(data.sessionId);
    if (!sessionResult.ok) return sessionResult;
    return {
        ok: true,
        value: {
            to: data.to,
            candidate: candidateResult.value,
            sessionId: sessionResult.value,
        },
    };
}

export function validateTargetSocketPayload(data: unknown): ValidationResult<TargetSocketPayload> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidSocketId(data.to)) {
        return { ok: false, message: 'Invalid target socket id.' };
    }
    const sessionResult = validateOptionalSessionId(data.sessionId);
    if (!sessionResult.ok) return sessionResult;
    return { ok: true, value: { to: data.to, sessionId: sessionResult.value } };
}

export function validateOptionalTargetSocketPayload(
    data: unknown
): ValidationResult<{ to?: string }> {
    if (data === undefined) {
        return { ok: true, value: {} };
    }
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (data.to !== undefined && !isValidSocketId(data.to)) {
        return { ok: false, message: 'Invalid target socket id.' };
    }
    return { ok: true, value: { to: data.to as string | undefined } };
}

export function validateMessageSendPayload(
    data: unknown
): ValidationResult<{ to: string; message: SanitizedChatMessagePayload }> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidSocketId(data.to)) {
        return { ok: false, message: 'Invalid target socket id.' };
    }
    if (!isPlainObject(data.message)) {
        return { ok: false, message: 'Message must be an object.' };
    }

    const { text, time } = data.message as MessageSendPayload['message'];
    if (typeof text !== 'string') {
        return { ok: false, message: 'Message text must be a string.' };
    }
    if (text.length > MAX_CHAT_MESSAGE_LENGTH) {
        return {
            ok: false,
            message: `Message exceeds maximum length of ${MAX_CHAT_MESSAGE_LENGTH} characters.`,
        };
    }
    if (text.trim().length === 0) {
        return { ok: false, message: 'Message text cannot be empty.' };
    }

    let safeTime: string;
    if (time === undefined) {
        safeTime = new Date().toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
        });
    } else if (typeof time === 'string' && time.length <= MAX_CHAT_TIME_LENGTH) {
        safeTime = time;
    } else {
        return { ok: false, message: 'Invalid message timestamp.' };
    }

    return {
        ok: true,
        value: {
            to: data.to,
            message: {
                text,
                time: safeTime,
                sender: 'remote',
            },
        },
    };
}

export function validateSkipPayload(data: unknown): ValidationResult<SkipPayload> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidRoomId(data.room)) {
        return { ok: false, message: 'Invalid room id.' };
    }
    if (data.to !== undefined && !isValidSocketId(data.to)) {
        return { ok: false, message: 'Invalid target socket id.' };
    }
    const sessionResult = validateOptionalSessionId(data.sessionId);
    if (!sessionResult.ok) return sessionResult;
    return {
        ok: true,
        value: {
            room: data.room,
            to: data.to as string | undefined,
            sessionId: sessionResult.value,
        },
    };
}

export function validateLeaveRoomPayload(data: unknown): ValidationResult<LeaveRoomPayload> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidRoomId(data.room)) {
        return { ok: false, message: 'Invalid room id.' };
    }
    return { ok: true, value: { room: data.room } };
}

export function validateMediaPermissionDeniedPayload(
    data: unknown
): ValidationResult<MediaPermissionDeniedPayload> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidRoomId(data.room)) {
        return { ok: false, message: 'Invalid room id.' };
    }
    if (data.to !== undefined && !isValidSocketId(data.to)) {
        return { ok: false, message: 'Invalid target socket id.' };
    }
    const sessionResult = validateOptionalSessionId(data.sessionId);
    if (!sessionResult.ok) return sessionResult;
    return {
        ok: true,
        value: {
            room: data.room,
            to: data.to as string | undefined,
            sessionId: sessionResult.value,
        },
    };
}

export function validateBrowserClosingPayload(
    data: unknown
): ValidationResult<BrowserClosingPayload> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidRoomId(data.room)) {
        return { ok: false, message: 'Invalid room id.' };
    }
    if (data.user !== undefined && (typeof data.user !== 'string' || data.user.length > MAX_EMAIL_LENGTH)) {
        return { ok: false, message: 'Invalid user field.' };
    }
    if (data.remote !== undefined && !isValidSocketId(data.remote)) {
        return { ok: false, message: 'Invalid remote socket id.' };
    }
    return {
        ok: true,
        value: {
            room: data.room,
            remote: data.remote as string | undefined,
        },
    };
}

export function validateDisconnectCallPayload(
    data: unknown
): ValidationResult<DisconnectCallPayload> {
    if (!isPlainObject(data)) {
        return { ok: false, message: 'Payload must be an object.' };
    }
    if (!isValidRoomId(data.room)) {
        return { ok: false, message: 'Invalid room id.' };
    }
    if (data.user !== undefined && (typeof data.user !== 'string' || data.user.length > MAX_EMAIL_LENGTH)) {
        return { ok: false, message: 'Invalid user field.' };
    }
    if (data.remote !== undefined && !isValidSocketId(data.remote)) {
        return { ok: false, message: 'Invalid remote socket id.' };
    }
    if (data.isReload !== undefined && typeof data.isReload !== 'boolean') {
        return { ok: false, message: 'Invalid isReload flag.' };
    }
    if (data.isStop !== undefined && typeof data.isStop !== 'boolean') {
        return { ok: false, message: 'Invalid isStop flag.' };
    }
    return {
        ok: true,
        value: {
            room: data.room,
            remote: data.remote as string | undefined,
            isReload: data.isReload === true,
            isStop: data.isStop === true,
        },
    };
}
