// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FraudzProvider, FraudzSessionInput } from "../src/index.js";

describe("server rendering", () => {
  it("renders without touching window or document", () => {
    const html = renderToString(
      <FraudzProvider siteId="site_test123"><form><FraudzSessionInput /></form></FraudzProvider>,
    );
    expect(html).toContain('name="fraudz_session"');
    expect(html).toContain('type="hidden"');
  });
});
