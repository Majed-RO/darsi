// What a teacher form does when its request doesn't get through: it says so
// and keeps what was typed, instead of falling through to the error page.

/** Set in the browser when a form's last request didn't get through. */
export type ConnectionState = { connectionLost?: true };

/**
 * Whether a Server Action call failed because the request never reached the
 * server or its answer never came back. The browser's fetch() fails with a
 * TypeError then, and nothing else does: redirect() and notFound() arrive as
 * their own errors, and a failure on the server as a plain Error.
 */
export function isConnectionLost(error: unknown): boolean {
  return error instanceof TypeError;
}

/**
 * Wraps a form's Server Action for useActionState: a dropped connection
 * becomes the state `keep` returns, marked `connectionLost`, and any other
 * failure is thrown again, so redirects, not-found and server errors behave
 * as before. A later answer from the server has no mark, so the message goes.
 */
export function catchConnectionLoss<
  State extends ConnectionState,
  Args extends unknown[],
>(
  action: (state: State, ...args: Args) => Promise<State>,
  keep?: (state: State, ...args: Args) => State,
): (state: State, ...args: Args) => Promise<State> {
  return async (state, ...args) => {
    try {
      return await action(state, ...args);
    } catch (error) {
      if (!isConnectionLost(error)) throw error;
      return { ...(keep ? keep(state, ...args) : state), connectionLost: true };
    }
  };
}

/** A field of a form's data as text: "" when it's missing or a file. */
export function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
