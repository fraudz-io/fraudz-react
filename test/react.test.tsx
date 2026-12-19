import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { FraudzProvider, FraudzSessionInput, useFraudz, useFraudzPageview } from "../src/index.js";
import { installTag, resetTag } from "./setup.js";

afterEach(resetTag);

const wrap = (props: Partial<Parameters<typeof FraudzProvider>[0]> = {}) =>
  ({ children }: { children: ReactNode }) => <FraudzProvider siteId="site_test123" {...props}>{children}</FraudzProvider>;

describe("FraudzProvider + useFraudz", () => {
  it("loads the real tag once and exposes the session and visitor ids", async () => {
    const { sent } = installTag();
    const { result } = renderHook(() => useFraudz(), { wrapper: wrap({ autoForms: false }) });
    await waitFor(() => expect(result.current.ready).toBe(true));
    const scripts = document.head.querySelectorAll("script[data-site]");
    expect(scripts).toHaveLength(1);
    expect(scripts[0]!.getAttribute("data-site")).toBe("site_test123");
    expect(scripts[0]!.getAttribute("data-auto-forms")).toBe("off");
    expect(result.current.sessionId).toMatch(/^s_/);
    expect(result.current.visitorId).toMatch(/^v_/);
    expect(sent[0]!.k).toBe("init");
    expect(sent[0]!.sid).toBe(result.current.sessionId);
  });

  it("queues track() calls made before the tag loads", async () => {
    const { sent } = installTag();
    const { result } = renderHook(() => useFraudz(), { wrapper: wrap() });
    act(() => result.current.track("signup", { email: "jane@acme.com" }));
    await waitFor(() => expect(sent.some((p) => p.e?.t === "signup")).toBe(true));
    expect(sent.find((p) => p.e?.t === "signup")!.e!.p).toEqual({ email: "jane@acme.com" });
  });

  it("updates the action when the collector returns a decision", async () => {
    installTag({ action: "block" });
    const { result } = renderHook(() => useFraudz(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.action).toBe("block"));
  });

  it("collects nothing until consent with requireConsent", async () => {
    const { sent } = installTag();
    const { result } = renderHook(() => useFraudz(), { wrapper: wrap({ requireConsent: true }) });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(document.head.querySelector("script[data-site]")!.getAttribute("data-consent")).toBe("required");
    expect(result.current.sessionId).toBeNull();
    expect(sent).toHaveLength(0);
    act(() => result.current.giveConsent());
    await waitFor(() => expect(result.current.sessionId).toMatch(/^s_/));
    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
  });

  it("applies the consent prop, even when it's true before the tag has loaded", async () => {
    const { sent } = installTag();
    const { result } = renderHook(() => useFraudz(), { wrapper: wrap({ requireConsent: true, consent: true }) });
    await waitFor(() => expect(result.current.sessionId).toMatch(/^s_/));
    expect(sent.length).toBeGreaterThan(0);
  });

  it("reports a load error (for example a blocked script)", async () => {
    installTag({ fail: true });
    const { result } = renderHook(() => useFraudz(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.error?.message).toMatch(/couldn't be loaded/));
    expect(result.current.ready).toBe(false);
  });

  it("throws outside the provider", () => {
    expect(() => renderHook(() => useFraudz())).toThrow(/inside <FraudzProvider>/);
  });
});

describe("FraudzSessionInput", () => {
  it("renders a hidden field with the session id", async () => {
    installTag();
    render(<FraudzProvider siteId="site_test123"><form aria-label="signup"><FraudzSessionInput /></form></FraudzProvider>);
    const input = screen.getByRole("form").querySelector('input[name="fraudz_session"]') as HTMLInputElement;
    expect(input.type).toBe("hidden");
    await waitFor(() => expect(input.value).toMatch(/^s_/));
  });
});

describe("useFraudzPageview", () => {
  it("records page views on route changes, not on the first render", async () => {
    const { sent } = installTag();
    let go: (path: string) => void = () => {};
    function App() {
      const [path, setPath] = useState("/");
      go = setPath;
      useFraudzPageview(path);
      return null;
    }
    render(<FraudzProvider siteId="site_test123"><App /></FraudzProvider>);
    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
    expect(sent.filter((p) => p.e?.t === "pageview")).toHaveLength(0);
    act(() => go("/pricing"));
    await waitFor(() => expect(sent.filter((p) => p.e?.t === "pageview")).toHaveLength(1));
  });
});
