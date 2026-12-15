/**
 * The most the app accepts from a form: each API route refuses more, and each field stops the
 * typing there, so a user meets the limit while typing rather than as a refused save.
 */

/** Columns of a board: a board wider than this is no longer read at a glance. */
export const MAX_COLUMNS = 10;
/** A project, a column or a status. */
export const MAX_NAME_LENGTH = 200;
/** The text of a note, saved whole. */
export const MAX_NOTE_LENGTH = 2_000_000;
/** A task, a capture or a draft. */
export const MAX_TITLE_LENGTH = 500;
export const MAX_CAPTURE_LENGTH = 200_000;
export const MAX_QUESTION_LENGTH = 4000;
/** A text value of a task property. */
export const MAX_PROPERTY_TEXT_LENGTH = 10_000;
export const MAX_SEARCH_LENGTH = 500;
/** Longer than any folder path a file system accepts. */
export const MAX_FOLDER_PATH_LENGTH = 4096;
