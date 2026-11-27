/**
 * Filter resonance limits (spec: audio engine, gain staging and guardrails). A resonant peak
 * on a sustained sound whistles, so every filter's Q is capped by type. Web Audio's Q is in
 * dB for low-pass and high-pass but linear for band-pass and peaking, hence the two units.
 */

/** Low-pass and high-pass: Butterworth (linear 1/√2, −3.01 dB) at most, never a bump. */
export const MAX_SHELVING_Q_DB = 20 * Math.log10(Math.SQRT1_2);

/** Band-pass: linear Q 1 at most (about 1.4 octaves wide); anything narrower starts to sing. */
export const MAX_BANDPASS_Q = 1;

/** A band-pass Q, capped. */
export const bandpassQ = (q: number) => Math.min(MAX_BANDPASS_Q, Math.max(0.1, q));

/** A low-pass or high-pass Q in dB, capped at Butterworth. */
export const passQ = (qDb: number) => Math.min(MAX_SHELVING_Q_DB, qDb);
