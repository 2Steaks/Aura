/**
 * Run `fn` once the audio clock has advanced `seconds` past now. Uses a silent
 * `ConstantSourceNode` as a timer, so it follows the context's own clock: real time live,
 * render time offline (where wall-clock timers would fire at the wrong moment). The callback
 * runs on the main thread shortly after that audio time; schedule anything sample-accurate
 * on the graph itself and use this only for clean-up.
 */
export function afterAudioTime(context: BaseAudioContext, seconds: number, fn: () => void): void {
  const now = context.currentTime;
  const timer = new ConstantSourceNode(context, { offset: 0 });
  timer.onended = () => {
    timer.disconnect();
    fn();
  };
  timer.start(now);
  timer.stop(now + Math.max(0, seconds));
}
