/**
 * @format
 */

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');

  const SafeAreaProvider = ({ children }: { children: React.ReactNode }) =>
    React.createElement(View, null, children);

  return {
    SafeAreaProvider,
    SafeAreaView: View,
    SafeAreaInsetsContext: React.createContext(null),
    initialWindowMetrics: null,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('react-native-toast-message', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Toast = () => React.createElement(View);
  Toast.show = jest.fn();
  return { __esModule: true, default: Toast };
});

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import App from '../App';
import ErrorBoundary from '../src/components/ui/ErrorBoundary';
import StartupAnimation from '../src/components/animations/StartupAnimation';
import { ThemeProvider } from '../src/context/ThemeContext';

describe('App', () => {
  it('renders the provider tree and startup screen, then unmounts cleanly', async () => {
    let tree!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(<App />);
      await new Promise<void>((resolve) => { setTimeout(() => resolve(), 0); });
    });

    expect(tree.toJSON()).not.toBeNull();
    expect(tree.root.findAllByType(ErrorBoundary).length).toBeGreaterThan(0);
    expect(tree.root.findByType(SafeAreaProvider)).toBeDefined();
    expect(tree.root.findByType(ThemeProvider)).toBeDefined();
    expect(tree.root.findByType(QueryClientProvider)).toBeDefined();
    expect(tree.root.findByType(StartupAnimation)).toBeDefined();

    const flattenText = (value: any): string => {
      if (typeof value === 'string' || typeof value === 'number') return String(value);
      if (Array.isArray(value)) return value.map(flattenText).join('');
      if (value && typeof value === 'object' && 'props' in value) return flattenText(value.props.children);
      return '';
    };
    const renderedText = tree.root.findAllByType(Text).map((node) => flattenText(node.props.children)).join('|');

    expect(renderedText).toContain('Circle');
    expect(renderedText).toContain('Your Neighborhood Hub');

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });

    expect(tree.toJSON()).toBeNull();
  });
});
