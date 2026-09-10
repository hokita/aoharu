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

/**
 * The same four identities again, as ink rather than fill.
 *
 * A seat colour does two different jobs, and one value cannot do both: a
 * fill on grass or cream — a pawn, a chip — where PLAYER_COLORS_CSS's bright
 * values are exactly the point; and text set directly on an overlay panel,
 * where those same values sit at 1.6–2.3:1 against the panel, well under
 * what a name someone has to read needs. This is a second table for the
 * second job, not a darkened PLAYER_COLORS_CSS — every fill use (pawns,
 * tokens, chips) keeps the original values untouched.
 *
 * "The panel" a reader sees is not pure white: it is PANEL_FILL at
 * PANEL_ALPHA (0.96) over the DIM_ALPHA scrim over that stage's own
 * backdrop (see LifeScene.ts), which composites out to somewhere around
 * #f6f6f7 rather than #ffffff — darkest under 社会人's dusk-city backdrop,
 * its roof colour being the darkest fill of all five stages. Each entry here
 * holds its board colour's hue exactly and is darkened only as far as
 * 4.5:1 against that worst-case composited panel demands (not against pure
 * white, which every value here already clears with room to spare), so a
 * seat still reads as the same seat in both places at once: seat 0 orange
 * vs orange, seat 3 red vs red. Used wherever PLAYER_COLORS_CSS used to
 * colour *text* — the status panel's name, the event popup's owner line,
 * the result panel's ranking row, the hand panel's target picker, and the
 * lobby's own seat label — never for a fill, which is what PLAYER_COLORS_CSS
 * is still for.
 */
export const PLAYER_TEXT_CSS = ['#a56100', '#208232', '#006edd', '#e40000'];
