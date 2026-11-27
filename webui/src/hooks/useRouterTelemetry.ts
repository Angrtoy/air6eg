"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchAir6Telemetry,
  INITIAL_TELEMETRY,
  type Air6Telemetry,
} from "@/lib/air6Api";

export type RouterTelemetry = Air6Telemetry;

export function useRouterTelemetry() {
  const queryClient = useQueryClient();

  const query = useQuery<Air6Telemetry>({
    queryKey: ["air6-telemetry"],
    queryFn: () => fetchAir6Telemetry(false),
    initialData: INITIAL_TELEMETRY,
    refetchInterval: 3000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const refreshNow = useCallback(
    async (forceModem = false) => {
      try {
        const fresh = await fetchAir6Telemetry(forceModem);
        queryClient.setQueryData(["air6-telemetry"], fresh);
        return fresh;
      } catch {
        await queryClient.invalidateQueries({ queryKey: ["air6-telemetry"] });
        return query.data;
      }
    },
    [queryClient, query.data]
  );

  return {
    ...query,
    data: query.data ?? INITIAL_TELEMETRY,
    refreshNow,
  };
}
