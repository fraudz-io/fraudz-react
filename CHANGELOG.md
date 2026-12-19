# Changelog

## 0.1.0 (2026-12-19)

First release.

- `<FraudzProvider>` loads the Fraudz tag once (server-render safe, consent mode, auto-forms option).
- `useFraudz()`: `ready`, `sessionId`, `visitorId`, live `action`, `error`, `track()`, `giveConsent()`.
- `<FraudzSessionInput>` hidden field and `useFraudzPageview()` for client-side routing.
- `"use client"` for the Next.js App Router; ESM, CommonJS and TypeScript types; React 17+.
