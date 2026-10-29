import { QueryClient } from "@tanstack/react-query";
import { STALE_TIME } from "./queryKeys";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: STALE_TIME.STANDARD,
      gcTime: 15 * 60_000, // 15 minutes garbage collection
      refetchOnWindowFocus: false, // Turn off automatic refetch on window focus
      retry: (failureCount, error) => {
        // Do not retry 401, 403, 404, or 422 errors
        if (error && typeof error === "object" && "status" in error) {
          const status = (error as { status?: number }).status;
          if (status === 401 || status === 403 || status === 404 || status === 422) {
            return false;
          }
        }
        return failureCount < 1;
      },
    },
    mutations: {
      retry: 0,
    },
  },
});
