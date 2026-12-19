/**
 * Official React bindings for Fraudz (https://fraudz.io/docs/libraries/).
 *
 *     <FraudzProvider siteId="site_123"> ... </FraudzProvider>
 *     const { track, sessionId, action } = useFraudz();
 */
export { FraudzProvider, useFraudz } from "./provider.js";
export type { FraudzProviderProps, FraudzState } from "./provider.js";
export { FraudzSessionInput, useFraudzPageview } from "./components.js";
export type { FraudzSessionInputProps } from "./components.js";
export { loadFraudz, DEFAULT_SRC } from "./loader.js";
export type { FraudzAction, FraudzOptions, FraudzTag } from "./types.js";
export const VERSION = "0.1.1";
