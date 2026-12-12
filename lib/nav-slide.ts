// Browser-only hand-off from a main-nav click to the page that mounts next (app/(app)/template.tsx),
// which fades it in. The direction is kept but unused since the slide became a fade (decision V).
// Other links set nothing, so they don't animate.
export type SlideFrom = "left" | "right" | null;

let pending: SlideFrom = null;

export function markNavSlide(fromIndex: number, toIndex: number) {
  pending = fromIndex < 0 || fromIndex === toIndex ? null : toIndex > fromIndex ? "right" : "left";
}

export const peekNavSlide = (): SlideFrom => pending;
export const clearNavSlide = () => {
  pending = null;
};
