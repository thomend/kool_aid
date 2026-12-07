import { useState } from "react";
import { BASEMAP_CREDITS, DATA_CREDITS } from "../attribution";
import { CloseIcon, InfoIcon } from "./Icons";

/**
 * Data credits on small screens, as the last card of the bottom stack (App.tsx),
 * so it never overlaps the panel. Desktop uses MapLibre's attribution control.
 */
export function Attribution() {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button className="attribution-button glass icon-button solo" aria-label="Data sources" onClick={() => setOpen(true)}>
        <InfoIcon />
      </button>
    );
  }
  return (
    <section className="attribution glass" aria-label="Data sources">
      <button className="icon-button close" aria-label="Close" onClick={() => setOpen(false)}>
        <CloseIcon />
      </button>
      <p className="section-label">Data sources</p>
      <p className="small subtle">
        {[...BASEMAP_CREDITS, ...DATA_CREDITS].map(({ label, href }, i) => (
          <span key={href}>
            {i > 0 && " · "}
            <a href={href} target="_blank" rel="noreferrer">
              {label}
            </a>
          </span>
        ))}
      </p>
    </section>
  );
}
