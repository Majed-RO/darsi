// What a teacher form does when its request doesn't get through: it says so
// and keeps what was typed, instead of falling through to the error page or
// spinning while a phone in airplane mode leaves the request waiting.

import {
  isConnectionLost,
  noteConnectionLost,
  whenReachable,
} from "@/client/connection";

/** Set in the browser when a form's last request didn't get through. */
export type ConnectionState = { connectionLost?: true };

/**
 * Wraps a form's Server Action for useActionState. It's sent only when the
 * phone is online and the server answers a short check (whenReachable); not
 * sending it, or a failed request, becomes the state `keep` returns, marked
 * `connectionLost`, and shows the offline line. Any other failure is thrown
 * again, so redirects, not-found and server errors behave as before. A later
 * answer from the server has no mark, so the message goes.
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
      return await whenReachable(() => action(state, ...args));
    } catch (error) {
      if (!isConnectionLost(error)) throw error;
      noteConnectionLost();
      return { ...(keep ? keep(state, ...args) : state), connectionLost: true };
    }
  };
}

/** A field of a form's data as text: "" when it's missing or a file. */
export function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
