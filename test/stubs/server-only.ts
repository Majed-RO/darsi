// The `server-only` package throws when it's imported outside React Server
// Components. Integration tests call server code directly, so Vitest swaps it
// for this empty module (vitest.config.mts).
export {};
