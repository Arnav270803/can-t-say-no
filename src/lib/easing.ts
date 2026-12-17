/** Frame-skipping easing: jumps in `count` equal steps, like an 8-bit sprite. */
export const stepped =
  (count: number) =>
  (t: number): number =>
    t >= 1 ? 1 : Math.floor(t * count) / count
