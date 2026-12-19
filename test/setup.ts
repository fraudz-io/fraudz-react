import { readFileSync } from "node:fs";
import { join } from "node:path";

import { _resetFraudzLoader } from "../src/loader.js";

const TAG = readFileSync(join(__dirname, "fixtures", "f.js"), "utf8");
const originalAppend = document.head.appendChild;

export interface Sent {
  k: string;
  e?: { t: string; p: Record<string, unknown> };
  sid: string;
  vid: string;
}

/**
 * Run the real Fraudz tag whenever a Fraudz <script> is added, with the collector mocked.
 * Returns the payloads the tag sent. `action` is what the mocked collector answers.
 */
// jsdom has no canvas: behave like a browser with WebGL turned off (the tag handles that).
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement["getContext"];

export function installTag(opts: { action?: string; fail?: boolean } = {}): { sent: Sent[] } {
  const sent: Sent[] = [];
  window.fetch = (async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ action: opts.action ?? "allow" }), { status: 200 });
  }) as typeof fetch;
  Object.defineProperty(navigator, "sendBeacon", { value: undefined, configurable: true });

  const append = originalAppend.bind(document.head);
  document.head.appendChild = (<T extends Node>(node: T): T => {
    const result = append(node);
    if (node instanceof HTMLScriptElement && node.src.includes("f.js")) {
      queueMicrotask(() => {
        if (opts.fail) {
          node.dispatchEvent(new Event("error"));
          return;
        }
        new Function(TAG)(); // the real tag: reads the script's data-* attributes and starts
        node.dispatchEvent(new Event("load"));
      });
    }
    return result;
  }) as typeof document.head.appendChild;
  return { sent };
}

export function resetTag(): void {
  document.head.appendChild = originalAppend;
  _resetFraudzLoader();
  delete (window as { Fraudz?: unknown }).Fraudz;
  document.head.querySelectorAll("script").forEach((s) => s.remove());
  sessionStorage.clear();
  localStorage.clear();
  document.cookie = "_fz_vid=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
}
