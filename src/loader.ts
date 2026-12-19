import type { FraudzOptions, FraudzTag } from "./types.js";

export const DEFAULT_SRC = "https://fraudz.io/f.js";

declare global {
  interface Window {
    Fraudz?: FraudzTag | { q: unknown[][]; track: (...args: unknown[]) => void };
  }
}

let loading: Promise<FraudzTag> | null = null;

function isTag(value: unknown): value is FraudzTag {
  return !!value && typeof value === "object" && (value as FraudzTag).loaded === true;
}

/**
 * Load the Fraudz tag once and resolve with its API. Calls to window.Fraudz.track made before it loads are
 * queued and sent when it does. Safe to call many times and during server rendering (it returns a promise that
 * never resolves on the server).
 */
export function loadFraudz(options: FraudzOptions): Promise<FraudzTag> {
  if (typeof window === "undefined" || typeof document === "undefined") return new Promise(() => {});
  if (isTag(window.Fraudz)) return Promise.resolve(window.Fraudz);
  if (loading) return loading;

  // The stub queues track() calls until the tag has loaded.
  if (!window.Fraudz) {
    const q: unknown[][] = [];
    window.Fraudz = { q, track: (...args: unknown[]) => void q.push(args) };
  }

  loading = new Promise<FraudzTag>((resolve, reject) => {
    const src = options.src ?? DEFAULT_SRC;
    let script = document.querySelector<HTMLScriptElement>(`script[data-site][src="${src}"]`);
    if (!script) {
      script = document.createElement("script");
      script.async = true;
      script.src = src;
      script.setAttribute("data-site", options.siteId);
      if (options.autoForms === false) script.setAttribute("data-auto-forms", "off");
      if (options.requireConsent) script.setAttribute("data-consent", "required");
      if (options.endpoint) script.setAttribute("data-endpoint", options.endpoint);
      document.head.appendChild(script);
    }
    const done = () => (isTag(window.Fraudz) ? resolve(window.Fraudz) : reject(new Error("The Fraudz tag loaded but didn't start")));
    script.addEventListener("load", done, { once: true });
    script.addEventListener("error", () => {
      loading = null; // allow a later retry
      reject(new Error(`The Fraudz tag couldn't be loaded from ${src}`));
    }, { once: true });
  });
  return loading;
}

/** Testing only: forget the loaded tag. */
export function _resetFraudzLoader(): void {
  loading = null;
}
