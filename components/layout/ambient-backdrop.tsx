// Soft background glow behind every page. Painted with radial gradients on one
// fixed layer: no blur filters and no scroll-linked motion, so scrolling never
// has to repaint it.
export default function AmbientBackdrop() {
  return <div aria-hidden="true" className="ambient-backdrop" />;
}
