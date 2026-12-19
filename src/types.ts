/** What your code should do with the current visitor: always "allow" in Monitor mode. */
export type FraudzAction = "allow" | "review" | "block";

/** The browser API the Fraudz tag puts on window.Fraudz (https://fraudz.io/docs/tracking/). */
export interface FraudzTag {
  loaded?: boolean;
  track(type: string, props?: Record<string, unknown>): void;
  sessionId(): string | null;
  visitorId(): string | null;
  decision(): FraudzAction;
  onDecision(callback: (action: FraudzAction) => void): void;
  consent(granted: boolean): void;
}

export interface FraudzOptions {
  /** Your site id (site_...), from the site's Settings in the Fraudz dashboard. */
  siteId: string;
  /** Score forms with an email or phone field automatically when submitted. Default true. */
  autoForms?: boolean;
  /** Collect nothing until consent is given (data-consent="required"). Default false. */
  requireConsent?: boolean;
  /** Tag URL. Default https://fraudz.io/f.js. */
  src?: string;
  /** Collector URL, if you proxy it. Rarely needed. */
  endpoint?: string;
}
