// Ambient declarations for the Deno global used by Supabase Edge Functions.
// These functions run on the Deno runtime, but the editor type-checks them with
// the project's Vite/Node TypeScript config, which has no Deno types. This file
// gives the editor just enough of the Deno API surface to resolve the global.
// It is not shipped to the runtime, where the real Deno types apply.

declare namespace Deno {
  export interface Env {
    get(key: string): string | undefined;
    set(key: string, value: string): void;
    has(key: string): boolean;
    delete(key: string): void;
    toObject(): Record<string, string>;
  }

  export const env: Env;

  export interface ServeHandlerInfo {
    remoteAddr: { hostname: string; port: number; transport: string };
  }

  export type ServeHandler = (
    request: Request,
    info: ServeHandlerInfo,
  ) => Response | Promise<Response>;

  export interface ServeOptions {
    port?: number;
    hostname?: string;
    signal?: AbortSignal;
    onListen?: (params: { hostname: string; port: number }) => void;
    onError?: (error: unknown) => Response | Promise<Response>;
  }

  export function serve(handler: ServeHandler): { finished: Promise<void> };
  export function serve(
    options: ServeOptions,
    handler: ServeHandler,
  ): { finished: Promise<void> };
}
