// A percent right as a bar against the pass mark: green past it, red under the
// 50% floor, amber between. One rule for a topic, a subject and the forecast.
import { GENERAL_AVERAGE, SUBJECT_FLOOR } from '@ree/shared';

export const goodFill = 'var(--accent-success)';
export const nearFill = 'var(--color-reeAmber)';
export const farFill = 'var(--accent-danger)';
export const passFill = (pct) => (pct >= GENERAL_AVERAGE ? goodFill : pct < SUBJECT_FLOOR ? farFill : nearFill);
/** MarkBar's props for it. */
export const passBar = (pct) => ({ value: pct, mark: GENERAL_AVERAGE, fill: passFill(pct) });
