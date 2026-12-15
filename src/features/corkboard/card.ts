/** Size of an index card on the board, in board units. Kept apart from the layout so the page ships no d3. */
export const CARD = { width: 168, height: 72 };

/** Past this many notes, cards would not fit the screen side by side: notes are laid out as pins (ADR 0032). */
export const CARD_LAYOUT_MAX = 40;
