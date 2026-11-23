/// <reference types="vitest/config" />
import { makeTestConfig } from "./vitest.config";

// Paid contract tests: real OpenRouter calls (cost + external flakiness).
// Not part of the PR gate — run by .github/workflows/contract.yml on schedule /
// manual dispatch, or locally with `npm run test:contract` (needs OPENROUTER_API_KEY).
export default makeTestConfig(["tests/contract/**/*.test.ts"]);
