let mockGate: any = { canFetch: false, currentUser: { _id: 'admin-1' }, profileReady: true };
const mockListAdminUsers = jest.fn();

jest.mock('../src/hooks/useAdminGate', () => ({
    useAdminGate: () => mockGate,
}));

jest.mock('../src/services/adminService', () => ({
    listAdminUsers: (...args: any[]) => mockListAdminUsers(...args),
    updateUserStatus: jest.fn(),
}));

jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({
        colors: {
            text: '#ffffff',
            textSecondary: '#cccccc',
            textMuted: '#888888',
            cardSoft: '#111111',
            borderSoft: '#333333',
            danger: '#ff0000',
            dangerSoft: '#330000',
            backdrop: '#222222',
            primary: '#6600ff',
            white: '#ffffff',
        },
        shadow: { md: {} },
    }),
}));

jest.mock('../src/components/admin/AdminGuard', () => ({
    __esModule: true,
    default: ({ children }: any) => children,
}));

jest.mock('../src/components/layout/AppScreen', () => ({
    __esModule: true,
    default: ({ children }: any) => children,
}));

jest.mock('../src/components/layout/ScreenHeader', () => ({
    __esModule: true,
    default: () => null,
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import AdminUsersScreen from '../src/screens/admin/AdminUsersScreen';

const flush = () => new Promise<void>((resolve) => setTimeout(() => resolve(), 0));
const navigation = { goBack: jest.fn(), navigate: jest.fn() };
const mountedTrees: ReactTestRenderer.ReactTestRenderer[] = [];

const renderScreen = async () => {
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(<AdminUsersScreen navigation={navigation} />);
        await flush();
    });
    mountedTrees.push(tree);
    return tree;
};

describe('AdminUsersScreen', () => {
    afterEach(async () => {
        for (const tree of mountedTrees.splice(0)) {
            await ReactTestRenderer.act(async () => {
                tree.unmount();
            });
        }
    });

    beforeEach(() => {
        mockGate = { canFetch: false, currentUser: { _id: 'admin-1' }, profileReady: true };
        mockListAdminUsers.mockReset();
        mockListAdminUsers.mockResolvedValue({ users: [], totalPages: 1 });
    });

    it('waits for admin authorization before requesting the privileged list', async () => {
        const tree = await renderScreen();
        expect(mockListAdminUsers).not.toHaveBeenCalled();

        mockGate = { canFetch: true, currentUser: { _id: 'admin-1' }, profileReady: true };
        await ReactTestRenderer.act(async () => {
            tree.update(<AdminUsersScreen navigation={navigation} />);
            await flush();
        });

        expect(mockListAdminUsers).toHaveBeenCalledTimes(1);
    });

    it('debounces search input into a single request', async () => {
        mockGate = { canFetch: true, currentUser: { _id: 'admin-1' }, profileReady: true };
        const tree = await renderScreen();
        expect(mockListAdminUsers).toHaveBeenCalledTimes(1);

        ReactTestRenderer.act(() => {
            tree.root.findByType(TextInput).props.onChangeText('ali');
        });
        expect(mockListAdminUsers).toHaveBeenCalledTimes(1);

        await ReactTestRenderer.act(async () => {
            await new Promise<void>((resolve) => setTimeout(() => resolve(), 350));
            await flush();
        });

        expect(mockListAdminUsers).toHaveBeenCalledTimes(2);
        expect(mockListAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({
            page: 1,
            limit: 20,
            q: 'ali',
        }));
    });

    it('shows a retryable error instead of an empty queue when the load fails', async () => {
        mockGate = { canFetch: true, currentUser: { _id: 'admin-1' }, profileReady: true };
        mockListAdminUsers.mockRejectedValueOnce(new Error('offline'));
        const tree = await renderScreen();

        const texts = tree.root.findAllByType(Text).map((node) => node.props.children);
        expect(texts).toContain('offline');
        expect(texts).not.toContain('No users found.');
        expect(texts).toContain('Retry');
    });
});
