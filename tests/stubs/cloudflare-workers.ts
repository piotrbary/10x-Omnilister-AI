// Vitest stand-in for the Workers runtime module "cloudflare:workers" (aliased in
// vitest.config.ts). Tests put fake bindings on `env`, e.g. env.AI_LIMITER = fake.
export const env: Record<string, unknown> = {};
