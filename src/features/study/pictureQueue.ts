/**
 * The small pictures of a list are drawn by the 3D view itself, one after the
 * other and never inside a frame. Between two frames the view can lend its
 * canvas for a moment: whatever is drawn there is overdrawn by the view before
 * the browser shows the canvas again. A few are drawn at a time, so that a
 * long list does not hold the page up; they appear a moment after the list,
 * as in the reference (ADD-80).
 */
const BUDGET_MS = 6;

const waiting: (() => void)[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function run(): void {
  timer = undefined;
  const until = performance.now() + BUDGET_MS;
  do waiting.shift()?.();
  while (waiting.length > 0 && performance.now() < until);
  if (waiting.length > 0) timer = setTimeout(run, 0);
}

/** Asks for `draw` to be called soon. Returns how to take the request back. */
export function schedulePicture(draw: () => void): () => void {
  waiting.push(draw);
  timer ??= setTimeout(run, 0);
  return () => {
    const at = waiting.indexOf(draw);
    if (at >= 0) waiting.splice(at, 1);
  };
}
