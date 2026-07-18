import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createContext, runInContext } from "node:vm";

const contentPath = resolve("dist/content.js");
const source = readFileSync(contentPath, "utf8");

if (/^\s*(?:import|export)\s/m.test(source)) {
  throw new Error("dist/content.js contains ESM syntax; Chrome content scripts must be classic scripts");
}

// Parsing as a Function verifies that the bundle is valid as a classic script. The IIFE
// keeps bundle declarations out of the page's global lexical scope when reinjected.
new Function(source);

if (!/^\s*\((?:function\s*\(\)|\(\)\s*=>)\s*\{/.test(source)) {
  throw new Error("dist/content.js is not wrapped in an IIFE");
}

const context = createContext({
  window: {},
  chrome: {
    runtime: { onMessage: { addListener() {} } },
    storage: { local: { async get() { return {}; }, async set() {}, async remove() {} } }
  },
  console
});
runInContext(source, context);
runInContext(source, context);

console.info("Verified content.js: classic script, no static imports, safe to reinject.");
