const ROOM_ID_CHARACTERS =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+[]{}|;:,.<>?';

export function generateRoomId(length = 15): string {
    let result = '';
    for (let i = 0; i < length; i++) {
        const randomIndex = Math.floor(Math.random() * ROOM_ID_CHARACTERS.length);
        result += ROOM_ID_CHARACTERS[randomIndex];
    }
    return result;
}
