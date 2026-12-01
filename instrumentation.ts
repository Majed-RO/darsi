// Runs once when the server starts. Importing env.ts validates every
// environment variable, so a bad setting fails at boot, not mid-request.
export async function register() {
  await import("./env");
}
