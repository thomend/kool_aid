// Data credits. The basemap brings its own to MapLibre's attribution control
// (desktop); on small screens our own card (components/Attribution.tsx) shows them all.

export const BASEMAP_CREDITS = [
  { label: "OpenFreeMap", href: "https://openfreemap.org" },
  { label: "© OpenMapTiles", href: "https://www.openmaptiles.org/" },
  { label: "© OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright" },
];

export const DATA_CREDITS = [
  // CC BY 4.0 requires this credit
  { label: "Stadtklimaanalyse Basel-Stadt (CC BY 4.0)", href: "https://creativecommons.org/licenses/by/4.0/" },
  { label: "data.bs.ch", href: "https://data.bs.ch" },
  { label: "swisstopo", href: "https://www.swisstopo.admin.ch" },
];

/** DATA_CREDITS as HTML for MapLibre's AttributionControl. */
export const DATA_ATTRIBUTION_HTML = DATA_CREDITS.map(
  ({ label, href }) => `<a href="${href}" target="_blank" rel="noreferrer">${label}</a>`,
);
