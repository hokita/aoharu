// One colour per *seat*, and that is the whole point of the file.
//
// These four lived in LifeScene keyed by player index, which meant a P1 + P3
// room drew P3 in P2's green: the colour a player picked in the lobby was not
// the colour their token kept. Keyed by seat, P1 is orange and P4 is red in
// the lobby row, on the board, in the status panel, on the event popup and in
// the result — everywhere a player is named.
//
// No imports, deliberately: presentation both scenes share has no business
// depending on the model.

export const PLAYER_COLORS_CSS = ['#ffb347', '#7ddf8f', '#8fc7ff', '#ff8a8a'];

/** The same colours, as Phaser wants them for a shape's fill. Derived, so they cannot drift. */
export const PLAYER_COLORS = PLAYER_COLORS_CSS.map((css) => Number.parseInt(css.slice(1), 16));
