import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { useAdminList } from '../src/hooks/useAdminList';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

type Latest = ReturnType<typeof useAdminList<any>>;
let latest: Latest;

const Probe = ({
    canFetch,
    fetcher,
    errorLabel = 'Failed to load.',
    reloadKey,
}: {
    canFetch: boolean;
    fetcher: (params: { page: number; limit: number }) => Promise<{ items: any[]; totalPages: number }>;
    errorLabel?: string;
    reloadKey?: string;
}) => {
    latest = useAdminList<any>({ canFetch, fetcher, errorLabel, reloadKey });
    return null;
};

describe('useAdminList', () => {
    beforeEach(() => {
        latest = undefined as unknown as Latest;
    });

    it('does not fetch until admin authorization resolves', async () => {
        const fetcher = jest.fn().mockResolvedValue({ items: [], totalPages: 1 });
        let tree!: ReactTestRenderer.ReactTestRenderer;

        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(<Probe canFetch={false} fetcher={fetcher} />);
            await flush();
        });
        expect(fetcher).not.toHaveBeenCalled();

        await ReactTestRenderer.act(async () => {
            tree.update(<Probe canFetch fetcher={fetcher} />);
            await flush();
        });
        expect(fetcher).toHaveBeenCalledTimes(1);
    });

    it('shows an error state distinct from an empty list and recovers on retry', async () => {
        const fetcher = jest
            .fn()
            .mockRejectedValueOnce(new Error('boom'))
            .mockResolvedValue({ items: [{ _id: 'u1' }], totalPages: 1 });

        await ReactTestRenderer.act(async () => {
            ReactTestRenderer.create(<Probe canFetch fetcher={fetcher} />);
            await flush();
        });

        expect(latest.error).toBe('boom');
        expect(latest.items).toHaveLength(0);

        await ReactTestRenderer.act(async () => {
            latest.retry();
            await flush();
        });

        expect(latest.error).toBeNull();
        expect(latest.items).toEqual([{ _id: 'u1' }]);
    });

    it('clamps an invalid page back to the available range', async () => {
        const fetcher = jest.fn().mockResolvedValue({ items: [], totalPages: 2 });

        await ReactTestRenderer.act(async () => {
            ReactTestRenderer.create(<Probe canFetch fetcher={fetcher} />);
            await flush();
        });

        await ReactTestRenderer.act(async () => {
            latest.setPage(9);
            await flush();
        });

        expect(latest.page).toBe(2);
        expect(fetcher).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
    });

    it('ignores a stale response after inputs change', async () => {
        let resolveFirst!: (value: { items: any[]; totalPages: number }) => void;
        const fetcher = jest
            .fn()
            .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
            .mockResolvedValue({ items: [{ _id: 'fresh' }], totalPages: 1 });
        let tree!: ReactTestRenderer.ReactTestRenderer;

        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(<Probe canFetch fetcher={fetcher} />);
        });

        await ReactTestRenderer.act(async () => {
            tree.update(<Probe canFetch fetcher={fetcher} reloadKey="changed" />);
            await flush();
        });

        await ReactTestRenderer.act(async () => {
            resolveFirst({ items: [{ _id: 'stale' }], totalPages: 1 });
            await flush();
        });

        expect(latest.items).toEqual([{ _id: 'fresh' }]);
    });
});
