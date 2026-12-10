import { api, ApiError, AppUser } from "@/lib/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

export const ME_QUERY_KEY = ["me"];

/** Angemeldeter Nutzer (null = nicht angemeldet). */
export const useAuth = () => {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: async (): Promise<AppUser | null> => {
      try {
        return await api.me();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const setUser = useCallback(
    (user: AppUser | null) => queryClient.setQueryData(ME_QUERY_KEY, user),
    [queryClient]
  );

  return {
    user: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    setUser,
  };
};
