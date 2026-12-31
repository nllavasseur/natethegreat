// 80.25 as 80 1/4", to the nearest eighth.
export function inches(n: number) {
  const eighths = Math.round(n * 8);
  const whole = Math.floor(eighths / 8);
  let [top, bottom] = [eighths % 8, 8];
  while (top && top % 2 === 0) [top, bottom] = [top / 2, bottom / 2];
  return `${whole || !top ? whole : ""}${whole && top ? " " : ""}${top ? `${top}/${bottom}` : ""}"`;
}
// 80.25 as 6' 8 1/4".
export function feetInches(n: number) {
  const eighths = Math.round(n * 8);
  const feet = Math.floor(eighths / 96);
  const rest = (eighths % 96) / 8;
  return [feet ? `${feet}'` : "", rest || !feet ? inches(rest) : ""].filter(Boolean).join(" ");
}

export type Run = { label: string; feet: number; hasGate: boolean };
// The posts on one straight run, all the same distance apart, center to center.
export function postLayout(run: Run, mostIn: number) {
  const spaces = Math.max(1, Math.ceil((run.feet * 12) / mostIn - 1e-9));
  const each = (run.feet * 12) / spaces;
  return { posts: spaces + 1, spaces, each, marks: Array.from({ length: spaces }, (_, i) => each * (i + 1)) };
}
