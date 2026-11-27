/**
 * Deterministic summing of many sources into one destination.
 *
 * Chromium sums the connections arriving at one node input in an order that varies between
 * runs (it keeps them in a hash set keyed by address). Float addition isn't associative, so
 * three or more connections into one input give renders that differ by a few float32 ULPs
 * from run to run, which breaks "same Seed, sample-identical render". Two inputs are fine
 * (a + b == b + a exactly). This helper sums any number of sources through a chain of
 * unity-gain nodes, each receiving exactly two connections, so the order is fixed.
 */
export function connectSummed(
  context: BaseAudioContext,
  sources: readonly AudioNode[],
  destination: AudioNode | AudioParam,
): AudioNode[] {
  const [first, ...rest] = sources;
  if (!first) return [];
  const created: AudioNode[] = [];
  let sum: AudioNode = first;
  for (const source of rest) {
    const next = new GainNode(context);
    sum.connect(next);
    source.connect(next);
    created.push(next);
    sum = next;
  }
  if (destination instanceof AudioParam) sum.connect(destination);
  else sum.connect(destination);
  return created;
}
