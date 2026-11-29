import { useCallback, useEffect, useRef, useState } from 'react';

import { formatErrorMessage } from '../utils/errorMessage';

type AdminListResult<T> = {
    items: T[];
    totalPages: number;
};

interface UseAdminListOptions<T> {
    canFetch: boolean;
    fetcher: (params: { page: number; limit: number }) => Promise<AdminListResult<T>>;
    errorLabel: string;
    /** Change this when fetcher inputs change so the current page reloads. */
    reloadKey?: string | number;
    limit?: number;
}

/**
 * Shared page-number state for admin lists. It prevents privileged requests
 * before authorization resolves, ignores stale responses, keeps failed loads
 * distinct from empty queues, and clamps the page after moderation actions.
 */
export const useAdminList = <T,>({
    canFetch,
    fetcher,
    errorLabel,
    reloadKey,
    limit = 20,
}: UseAdminListOptions<T>) => {
    const [items, setItems] = useState<T[]>([]);
    const [page, setPageState] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);

    const seqRef = useRef(0);
    const fetcherRef = useRef(fetcher);
    const canFetchRef = useRef(canFetch);
    const pageRef = useRef(page);
    const limitRef = useRef(limit);
    const errorLabelRef = useRef(errorLabel);

    fetcherRef.current = fetcher;
    canFetchRef.current = canFetch;
    pageRef.current = page;
    limitRef.current = limit;
    errorLabelRef.current = errorLabel;

    const setPage = useCallback((next: number) => {
        setPageState(Math.max(1, next));
    }, []);

    const load = useCallback(async () => {
        if (!canFetchRef.current) return;

        const seq = ++seqRef.current;
        const currentPage = pageRef.current;
        setLoading(true);
        setError(null);

        try {
            const result = await fetcherRef.current({ page: currentPage, limit: limitRef.current });
            if (seq !== seqRef.current) return;

            const safeTotalPages = Math.max(1, result.totalPages || 1);
            if (currentPage > safeTotalPages) {
                setPageState(safeTotalPages);
                return;
            }

            setItems(Array.isArray(result.items) ? result.items : []);
            setTotalPages(safeTotalPages);
        } catch (err) {
            if (seq === seqRef.current) {
                setItems([]);
                setError(formatErrorMessage(err, errorLabelRef.current));
            }
        } finally {
            if (seq === seqRef.current) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load, canFetch, page, attempt, reloadKey, errorLabel]);

    const retry = useCallback(() => setAttempt((value) => value + 1), []);

    return {
        items,
        page,
        totalPages,
        loading,
        error,
        setPage,
        retry,
        refresh: load,
    };
};
