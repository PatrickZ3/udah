// Browser-only hand-off from a main-nav click to the page that mounts next (app/(app)/template.tsx):
// a later nav item slides in from the right, an earlier one from the left. Other links set nothing,
// so they don't slide.
export type SlideFrom = "left" | "right" | null;

let pending: SlideFrom = null;

export function markNavSlide(fromIndex: number, toIndex: number) {
  pending = fromIndex < 0 || fromIndex === toIndex ? null : toIndex > fromIndex ? "right" : "left";
}

export const peekNavSlide = (): SlideFrom => pending;
export const clearNavSlide = () => {
  pending = null;
};
