export const NICKNAME_MAX = 12;

export type NicknameCheck =
  | { ok: true; name: string }
  | { ok: false; reason: "empty" }
  | { ok: false; reason: "tooLong"; length: number };

/** Length counts Unicode characters (an emoji is one), matching the database's char_length. */
export function checkNickname(raw: string): NicknameCheck {
  const name = raw.trim();
  if (!name) return { ok: false, reason: "empty" };
  const length = [...name].length;
  if (length > NICKNAME_MAX) return { ok: false, reason: "tooLong", length };
  return { ok: true, name };
}
