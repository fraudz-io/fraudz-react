import { useEffect, useRef, type InputHTMLAttributes } from "react";

import { useFraudz } from "./provider.js";

export interface FraudzSessionInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue"> {
  /** Form field name. Default "fraudz_session". */
  name?: string;
}

/**
 * A hidden form field holding the Fraudz session id, so your server can send it with the lead check
 * (POST /api/v1/check/lead with session_id). Empty until the tag starts.
 */
export function FraudzSessionInput({ name = "fraudz_session", ...rest }: FraudzSessionInputProps) {
  const { sessionId } = useFraudz();
  return <input {...rest} type="hidden" name={name} value={sessionId ?? ""} readOnly />;
}

/**
 * Record a page view whenever `key` changes, for apps with client-side routing (the tag only sees the first
 * page load). Pass the current path, e.g. useFraudzPageview(location.pathname) or usePathname() in Next.js.
 */
export function useFraudzPageview(key: string): void {
  const { track } = useFraudz();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (last.current === null) {
      last.current = key; // the tag records the first page itself
      return;
    }
    if (last.current !== key) {
      last.current = key;
      track("pageview");
    }
  }, [key, track]);
}
