/** Tiny event helper so pages do not import the full ProfileCustomizer bundle. */
export function openProfileCustomizer() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("zora:open-customizer"));
}
