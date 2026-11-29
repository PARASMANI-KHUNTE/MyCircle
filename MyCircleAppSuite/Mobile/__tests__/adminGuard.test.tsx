let mockAuth: any = { user: null, isLoading: false };

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => mockAuth,
}));

jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({
        colors: { text: '#ffffff', textSecondary: '#cccccc', primary: '#6600ff', white: '#ffffff' },
    }),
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
import { Text, TouchableOpacity } from 'react-native';
import AdminGuard from '../src/components/admin/AdminGuard';

describe('AdminGuard', () => {
    beforeEach(() => {
        mockAuth = { user: null, isLoading: false };
    });

    const pressGoBack = (tree: ReactTestRenderer.ReactTestRenderer) => {
        const button = tree.root.findAllByType(TouchableOpacity).find((node) =>
            node.findAllByType(Text).some((text) => text.props.children === 'Go back')
        );
        button!.props.onPress();
    };

    it('resets to MainTabs when there is no screen to go back to', () => {
        const navigation = { canGoBack: () => false, goBack: jest.fn(), reset: jest.fn() };
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(
                <AdminGuard navigation={navigation}><React.Fragment /></AdminGuard>
            );
        });
        ReactTestRenderer.act(() => {
            pressGoBack(tree);
        });

        expect(navigation.goBack).not.toHaveBeenCalled();
        expect(navigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'MainTabs' }] });
    });

    it('uses goBack when navigation has history', () => {
        const navigation = { canGoBack: () => true, goBack: jest.fn(), reset: jest.fn() };
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(
                <AdminGuard navigation={navigation}><React.Fragment /></AdminGuard>
            );
        });
        ReactTestRenderer.act(() => {
            pressGoBack(tree);
        });

        expect(navigation.goBack).toHaveBeenCalledTimes(1);
        expect(navigation.reset).not.toHaveBeenCalled();
    });
});
