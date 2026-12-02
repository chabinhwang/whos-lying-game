const HUES = [12, 38, 96, 152, 188, 214, 262, 300, 334];

/** A stable color for a fictional nickname. No real profile images are used. */
export const avatarHue = (name: string): number => {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[hash % HUES.length] ?? 214;
};
