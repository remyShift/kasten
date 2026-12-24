/** From this version on, a plugin may write the text of its folder's notes and create new ones (ADR 0035). */
export const NOTE_WRITING_API_VERSION = 2;

/** The plugin API versions this Kasten speaks (ADR 0031); dropping one is a breaking change of Kasten. */
export const KNOWN_API_VERSIONS: readonly number[] = [1, NOTE_WRITING_API_VERSION];
