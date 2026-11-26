// Which house types may be placed on which plot.
//
// Source: architect's typology plan (podklady/revize3, „typologie domů – jaký může na konkrétním pozemku stát typ
// domu“, 11/2026), applied strictly: plots in the middle of the blocks take house C only, the other plots in the
// drawing any of A–D. Plots 52 and 53 are not in the drawing → no type until the architect assigns one.
// The engine (js/core/compat.js) reads `overrides` (plot number → permitted type ids) before `rules`.

const C_ONLY = [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50];
const NOT_IN_TYPOLOGY = [52, 53];

export const plotHouseCompatibility = {
  confirmed: true,
  note: "Typy domů podle typologie architekta: na parcelách uprostřed bloků jen dům C, na ostatních A–D.",
  rules: [],
  overrides: Object.fromEntries([...C_ONLY.map((no) => [no, ["C"]]), ...NOT_IN_TYPOLOGY.map((no) => [no, []])]),
};
