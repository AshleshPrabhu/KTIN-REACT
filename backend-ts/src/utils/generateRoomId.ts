import crypto from 'crypto';

const ROOM_ID_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function generateRoomId(length = 32): string {
    const bytes = crypto.randomBytes(length);
    let result = '';
    for (let i = 0; i < length; i++) {
        result += ROOM_ID_CHARACTERS[bytes[i] % ROOM_ID_CHARACTERS.length];
    }
    return result;
}
