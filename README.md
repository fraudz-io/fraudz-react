# fraudz-react

[![npm](https://img.shields.io/npm/v/fraudz-react)](https://www.npmjs.com/package/fraudz-react)
[![CI](https://github.com/fraudz-io/fraudz-react/actions/workflows/ci.yml/badge.svg)](https://github.com/fraudz-io/fraudz-react/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/fraudz-io/fraudz-react/blob/main/LICENSE)

Official React bindings for [Fraudz](https://fraudz.io), which detects **AI bots, fake leads and click fraud**
and explains every score. Load the Fraudz tag in React and Next.js apps, track leads, pass the session to your
server and react to decisions, with hooks.

```bash
npm install fraudz-react
```

React 17+. Works with Vite, Next.js (App and Pages Router), Remix and Create React App. No dependencies,
TypeScript types included, safe to render on the server.

## Quick start

Wrap your app once, with your site id from the [Fraudz dashboard](https://fraudz.io/app/) (Settings):

```tsx
import { FraudzProvider } from "fraudz-react";

export default function App() {
  return (
    <FraudzProvider siteId="site_...">
      <Routes />
    </FraudzProvider>
  );
}
```

That's all the tag needs: every visit is scored, and forms with an email or phone field are scored as leads
when submitted.

### Send the session with your form

For the most accurate lead checks, send the session id with the form, then check the lead from your server with
the [server API](https://fraudz.io/docs/server-api/) or a [server library](https://fraudz.io/docs/libraries/):

```tsx
import { FraudzSessionInput } from "fraudz-react";

<form method="post" action="/signup">
  <input name="email" type="email" />
  <FraudzSessionInput />   {/* hidden field "fraudz_session" */}
  <button>Sign up</button>
</form>
```

### Forms that submit with JavaScript

```tsx
import { useFraudz } from "fraudz-react";

function SignupForm() {
  const { track, sessionId } = useFraudz();

  async function onSubmit(values: { email: string }) {
    track("signup", { email: values.email });
    await fetch("/api/signup", { method: "POST", body: JSON.stringify({ ...values, fraudzSession: sessionId }) });
  }
  // ...
}
```

### React to decisions

```tsx
const { action } = useFraudz();   // "allow" | "review" | "block"; always "allow" in Monitor mode

if (action === "block") return <p>We couldn't verify this browser. Contact support if this is a mistake.</p>;
```

Client-side checks help real visitors, but a determined bot can skip them: always check leads on your server too.

## Next.js

The package is marked `"use client"`, so the provider can go straight into the root layout:

```tsx
// app/layout.tsx
import { FraudzProvider } from "fraudz-react";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <FraudzProvider siteId={process.env.NEXT_PUBLIC_FRAUDZ_SITE_ID!}>{children}</FraudzProvider>
      </body>
    </html>
  );
}
```

Record client-side navigations as page views (the tag sees the first page load by itself):

```tsx
"use client";
import { usePathname } from "next/navigation";
import { useFraudzPageview } from "fraudz-react";

export function FraudzPageviews() {
  useFraudzPageview(usePathname());
  return null;
}
```

With React Router, use `useFraudzPageview(useLocation().pathname)`.

## Consent

To collect nothing until the visitor consents ([consent mode](https://fraudz.io/docs/consent/)):

```tsx
<FraudzProvider siteId="site_..." requireConsent consent={visitorAccepted}>
```

or call `giveConsent()` from `useFraudz()` in your consent banner. Before consent the tag makes no requests and
sets no cookie; `track()` calls are queued.

## API

### `<FraudzProvider>`

| Prop | Default | |
|---|---|---|
| `siteId` | required | Your site id (`site_...`) |
| `autoForms` | `true` | Score forms with an email or phone field automatically |
| `requireConsent` | `false` | Collect nothing until consent |
| `consent` | | With `requireConsent`: `true` starts collecting |
| `src` | `https://fraudz.io/f.js` | Tag URL |
| `endpoint` | | Collector URL, if you proxy it |

### `useFraudz()`

| Field | |
|---|---|
| `ready` | `true` once the tag has loaded |
| `sessionId` | The visit's id (`s_...`), or `null` before the tag starts |
| `visitorId` | The browser's id (`v_...`) |
| `action` | `"allow"`, `"review"` or `"block"` |
| `error` | Set if the tag couldn't load (for example blocked by an extension) |
| `track(type, props)` | Record `"lead"`, `"signup"` or any custom event; queued until the tag loads |
| `giveConsent()` | Start collecting in consent mode |

### Also exported

`<FraudzSessionInput name="fraudz_session" />`, `useFraudzPageview(key)`, and `loadFraudz(options)` to load
the tag outside React.

## Links

- Docs: [React and Next.js](https://fraudz.io/docs/libraries/#react) · [Install](https://fraudz.io/docs/install/) · [Tracking](https://fraudz.io/docs/tracking/) · [Consent](https://fraudz.io/docs/consent/)
- Server libraries: [Python](https://github.com/fraudz-io/fraudz-python) · [PHP](https://github.com/fraudz-io/fraudz-php) · [Node.js](https://github.com/fraudz-io/fraudz-nodejs)
- News: [@fraudz_io on X](https://x.com/fraudz_io) · Support: hello@fraudz.io

MIT licensed. Made by [Fraudz](https://fraudz.io).
