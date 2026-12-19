import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { loadFraudz } from "./loader.js";
import type { FraudzAction, FraudzOptions, FraudzTag } from "./types.js";

export interface FraudzState {
  /** True once the tag has loaded. */
  ready: boolean;
  /** The current visit's id (s_...), to send with forms to your server; null until the tag starts. */
  sessionId: string | null;
  /** The browser's id (v_...); null until the tag starts. */
  visitorId: string | null;
  /** What to do with this visitor: "allow", "review" or "block". Always "allow" in Monitor mode. */
  action: FraudzAction;
  /** The load error, if the tag couldn't be loaded (blocked by an extension or the network). */
  error: Error | null;
  /** Record a lead, sign-up or custom event. Queued until the tag has loaded. */
  track: (type: string, props?: Record<string, unknown>) => void;
  /** Start collecting when the provider was rendered with requireConsent. */
  giveConsent: () => void;
}

const FraudzContext = createContext<FraudzState | null>(null);

export interface FraudzProviderProps extends FraudzOptions {
  /** With requireConsent: true starts collecting (same as calling giveConsent()). */
  consent?: boolean;
  children?: ReactNode;
}

/**
 * Loads the Fraudz tag once for the app and shares its state. Put it near the root of your app.
 *
 *     <FraudzProvider siteId="site_123">...</FraudzProvider>
 */
export function FraudzProvider({ siteId, autoForms, requireConsent, src, endpoint, consent, children }: FraudzProviderProps) {
  const [tag, setTag] = useState<FraudzTag | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [ids, setIds] = useState<{ sessionId: string | null; visitorId: string | null }>({ sessionId: null, visitorId: null });
  const [action, setAction] = useState<FraudzAction>("allow");
  const consentGiven = useRef(false);

  const refreshIds = useCallback((t: FraudzTag) => {
    setIds({ sessionId: t.sessionId(), visitorId: t.visitorId() });
  }, []);

  useEffect(() => {
    let active = true;
    loadFraudz({ siteId, autoForms, requireConsent, src, endpoint }).then(
      (t) => {
        if (!active) return;
        setTag(t);
        refreshIds(t);
        setAction(t.decision());
        t.onDecision((a) => {
          if (!active) return;
          setAction(a);
          refreshIds(t);
        });
      },
      (err: Error) => active && setError(err),
    );
    return () => {
      active = false;
    };
    // The tag is loaded once per page; options are read the first time only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const giveConsent = useCallback(() => {
    consentGiven.current = true;
    if (tag) {
      tag.consent(true);
      refreshIds(tag);
    }
  }, [tag, refreshIds]);

  useEffect(() => {
    if (consent) giveConsent();
  }, [consent, giveConsent]);

  // Consent given before the tag finished loading: apply it now.
  useEffect(() => {
    if (tag && consentGiven.current) {
      tag.consent(true);
      refreshIds(tag);
    }
  }, [tag, refreshIds]);

  const track = useCallback((type: string, props?: Record<string, unknown>) => {
    if (typeof window !== "undefined") window.Fraudz?.track(type, props);
  }, []);

  const value = useMemo<FraudzState>(
    () => ({ ready: !!tag, sessionId: ids.sessionId, visitorId: ids.visitorId, action, error, track, giveConsent }),
    [tag, ids, action, error, track, giveConsent],
  );
  return <FraudzContext.Provider value={value}>{children}</FraudzContext.Provider>;
}

/** Fraudz state and actions. Must be used inside <FraudzProvider>. */
export function useFraudz(): FraudzState {
  const ctx = useContext(FraudzContext);
  if (!ctx) throw new Error("useFraudz must be used inside <FraudzProvider>");
  return ctx;
}
