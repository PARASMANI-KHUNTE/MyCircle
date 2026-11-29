const mockGate: any = { canFetch: true, currentUser: { _id: 'admin-1' }, profileReady: true };
const mockListAdminSubmissions = jest.fn();
const mockUpdateSupportSubmission = jest.fn();

jest.mock('../src/hooks/useAdminGate', () => ({
    useAdminGate: () => mockGate,
}));

jest.mock('../src/services/adminService', () => ({
    listAdminSubmissions: (...args: any[]) => mockListAdminSubmissions(...args),
    updateSupportSubmission: (...args: any[]) => mockUpdateSupportSubmission(...args),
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
            primary: '#6600ff',
            white: '#ffffff',
            backdrop: '#222222',
            overlay: 'rgba(0,0,0,0.5)',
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
import { Text, TextInput, TouchableOpacity } from 'react-native';
import AdminSubmissionsScreen from '../src/screens/admin/AdminSubmissionsScreen';

const flush = () => new Promise<void>((resolve) => setTimeout(() => resolve(), 0));
const submissions = [
    {
        _id: 'sub-1',
        type: 'report',
        status: 'open',
        createdAt: '2026-01-01T00:00:00.000Z',
        message: 'First report',
        response: '',
        reporter: { displayName: 'Alice' },
    },
    {
        _id: 'sub-2',
        type: 'help',
        status: 'open',
        createdAt: '2026-01-02T00:00:00.000Z',
        message: 'Second report',
        response: '',
        reporter: { displayName: 'Bob' },
    },
];

describe('AdminSubmissionsScreen', () => {
    beforeEach(() => {
        mockListAdminSubmissions.mockReset();
        mockListAdminSubmissions.mockResolvedValue({ submissions, totalPages: 1 });
        mockUpdateSupportSubmission.mockReset();
        mockUpdateSupportSubmission.mockResolvedValue({});
    });

    it('clears only the response draft that was submitted', async () => {
        let tree!: ReactTestRenderer.ReactTestRenderer;
        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(<AdminSubmissionsScreen navigation={{ goBack: jest.fn() }} />);
            await flush();
        });

        const inputs = tree.root.findAllByType(TextInput);
        expect(inputs).toHaveLength(2);

        ReactTestRenderer.act(() => {
            inputs[0].props.onChangeText('draft one');
            inputs[1].props.onChangeText('draft two');
        });

        const inProgressButton = tree.root.findAllByType(TouchableOpacity).find((node) =>
            node.findAllByType(Text).some((text) => text.props.children === 'in progress')
        );
        expect(inProgressButton).toBeDefined();

        await ReactTestRenderer.act(async () => {
            inProgressButton!.props.onPress();
            await flush();
        });

        expect(mockUpdateSupportSubmission).toHaveBeenCalledWith('sub-1', {
            status: 'in_progress',
            response: 'draft one',
        });
        expect(mockListAdminSubmissions).toHaveBeenCalledTimes(2);

        const updatedInputs = tree.root.findAllByType(TextInput);
        expect(updatedInputs[0].props.value).toBe('');
        expect(updatedInputs[1].props.value).toBe('draft two');
    });
});
