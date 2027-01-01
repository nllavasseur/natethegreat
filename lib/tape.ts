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
// To the nearest sixteenth, for steel. 70.5 as 70 1/2".
export function sixteenths(n: number) {
  const all = Math.round(n * 16);
  const whole = Math.floor(all / 16);
  let [top, bottom] = [all % 16, 16];
  while (top && top % 2 === 0) [top, bottom] = [top / 2, bottom / 2];
  return `${whole || !top ? whole : ""}${whole && top ? " " : ""}${top ? `${top}/${bottom}` : ""}"`;
}
