"use client";

import { useEffect, useState } from "react";
import { fetchCrmUsers } from "@/lib/crm-api";
import type { CrmListParams, CrmUserListDto } from "@/types/crm";

/** Delay before a typed search hits the API, so each keystroke doesn't. */
const SEARCH_DEBOUNCE_MS = 300;

export interface UseCrmUsersResult {
  data: CrmUserListDto | null;
  isLoading: boolean;
  error: string | null;
}

/**
 * Loads one page of `GET /api/crm/users` for the given params (Hito 20).
 * Search is debounced; every other param change fetches immediately. A
 * stale response (params changed while in flight) is discarded. Pass a
 * new `reloadKey` to force a refetch with the same params.
 */
export function useCrmUsers(params: CrmListParams, reloadKey = 0): UseCrmUsersResult {
  const [data, setData] = useState<CrmUserListDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState(params.search);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(params.search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [params.search]);

  const { segment, tagId, sort, order, page, pageSize } = params;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const result = await fetchCrmUsers({ search: debouncedSearch, segment, tagId, sort, order, page, pageSize });
        if (!cancelled) {
          setData(result);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("No se pudieron cargar los clientes.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [debouncedSearch, segment, tagId, sort, order, page, pageSize, reloadKey]);

  return { data, isLoading, error };
}
