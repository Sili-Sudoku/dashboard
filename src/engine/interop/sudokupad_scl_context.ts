import type { readHeader, readCanvas } from "./sudokupad_scl_start.ts";
import type { readCages, readSpecialCages } from "./sudokupad_scl_cages.ts";
import type { readOverlays, declareUnderlayState } from "./sudokupad_scl_overlays.ts";
import type { readUnderlays, readGeometry } from "./sudokupad_scl_underlays.ts";
import type { readSolution, readCellArrows } from "./sudokupad_scl_cells.ts";
import type { readHotCages, readDots } from "./sudokupad_scl_rules.ts";
import type { readOutsideArrows } from "./sudokupad_scl_outside.ts";
import type { readLines, readLineRules } from "./sudokupad_scl_lines.ts";

// The values that the stages of the SCL import share. Stage K gets the values of the stages before it.
export type Ctx0 = Exclude<ReturnType<typeof readHeader>, Error>;
export type Ctx1 = Ctx0 & ReturnType<typeof readCanvas>;
export type Ctx2 = Ctx1 & ReturnType<typeof readCages>;
export type Ctx3 = Ctx2 & ReturnType<typeof readOverlays>;
export type Ctx4 = Ctx3 & ReturnType<typeof declareUnderlayState>;
export type Ctx5 = Ctx4 & ReturnType<typeof readUnderlays>;
export type Ctx6 = Ctx5 & ReturnType<typeof readGeometry>;
export type Ctx7 = Ctx6 & ReturnType<typeof readSolution>;
export type Ctx8 = Ctx7 & ReturnType<typeof readSpecialCages>;
export type Ctx9 = Ctx8 & ReturnType<typeof readCellArrows>;
export type Ctx10 = Ctx9 & ReturnType<typeof readHotCages>;
export type Ctx11 = Ctx10 & ReturnType<typeof readDots>;
export type Ctx12 = Ctx11 & ReturnType<typeof readOutsideArrows>;
export type Ctx13 = Ctx12 & ReturnType<typeof readLines>;
export type Ctx14 = Ctx13 & ReturnType<typeof readLineRules>;
