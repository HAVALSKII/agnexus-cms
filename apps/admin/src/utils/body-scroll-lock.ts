let lockCount = 0;

let originalOverflow = "";
let originalPaddingRight = "";

export function lockBodyScroll(): void {
  if (typeof document === "undefined") return;

  lockCount += 1;

  if (lockCount > 1) return;

  const body = document.body;
  const scrollbarWidth =
    window.innerWidth - document.documentElement.clientWidth;

  originalOverflow = body.style.overflow;
  originalPaddingRight = body.style.paddingRight;

  const currentPaddingRight =
    Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;

  body.style.overflow = "hidden";

  if (scrollbarWidth > 0) {
    body.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;
  }
}

export function unlockBodyScroll(): void {
  if (typeof document === "undefined" || lockCount === 0) return;

  lockCount -= 1;

  if (lockCount > 0) return;

  document.body.style.overflow = originalOverflow;
  document.body.style.paddingRight = originalPaddingRight;
}
