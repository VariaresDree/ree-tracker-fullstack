// What the bars' colours mean. A subject's forecast is read against the pass
// mark: green past it, red under the 50% floor, amber between.
import { GENERAL_AVERAGE, SUBJECT_FLOOR } from '@ree/shared';

export const goodFill = 'var(--accent-success)';
export const nearFill = 'var(--color-reeAmber)';
export const farFill = 'var(--accent-danger)';
export const passFill = (pct) => (pct >= GENERAL_AVERAGE ? goodFill : pct < SUBJECT_FLOOR ? farFill : nearFill);
/** MarkBar's props for it. */
export const passBar = (pct) => ({ value: pct, mark: GENERAL_AVERAGE, fill: passFill(pct) });
/** A topic's colour is its mastery word's, on Results and on Syllabus alike. */
export const bandFill = { mastered: 'var(--color-reeGreen)', proficient: 'var(--color-reeCyan)', developing: 'var(--color-reeAmber)', novice: 'var(--color-reeRed)' };
