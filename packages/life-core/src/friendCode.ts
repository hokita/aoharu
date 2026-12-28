export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const FRIEND_CODE_LENGTH = 8;

export function friendCodeInput(typed: string): string {
  return [...typed.toUpperCase()]
    .filter((char) => CODE_ALPHABET.includes(char))
    .slice(0, FRIEND_CODE_LENGTH)
    .join('');
}
