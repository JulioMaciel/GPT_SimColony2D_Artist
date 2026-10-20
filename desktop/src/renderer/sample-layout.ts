// Keep both square samples and the full explanation visible in shorter windows.
export function fitSamplePair(popover: HTMLElement) {
  const pair = popover.querySelector<HTMLElement>(".property-sample-pair");
  if (!pair) return;
  pair.style.maxWidth = "";
  const overflow = popover.scrollHeight - popover.clientHeight;
  if (overflow > 0) pair.style.maxWidth = `${Math.max(10, pair.clientWidth - 2 * overflow)}px`;
}
