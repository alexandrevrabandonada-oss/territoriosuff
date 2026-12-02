export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function startSafeViewTransition(update: () => void): void {
  if (typeof document === "undefined" || prefersReducedMotion()) {
    update();
    return;
  }
  const docWithVt = document as Document & {
    startViewTransition?: (cb: () => void) => { finished?: Promise<void> };
  };
  if (typeof docWithVt.startViewTransition === "function") {
    try {
      docWithVt.startViewTransition(update);
      return;
    } catch {
      // Fallback safely
    }
  }
  update();
}
