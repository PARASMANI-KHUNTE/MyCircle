import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import AdminGuard from '../../components/admin/AdminGuard';
import AppScreen from '../../components/layout/AppScreen';
import ScreenHeader from '../../components/layout/ScreenHeader';
import { useTheme } from '../../context/ThemeContext';
import { useAdminGate } from '../../hooks/useAdminGate';
import { getAdminOverview } from '../../services/adminService';
import { formatErrorMessage } from '../../utils/errorMessage';
import { ACCESSIBILITY_HIT_SLOP } from '../../utils/accessibility';

const cards = [
    { key: 'users', label: 'Users' },
    { key: 'posts', label: 'Posts' },
    { key: 'deals', label: 'Deals' },
    { key: 'openReports', label: 'Open reports' },
    { key: 'openSubmissions', label: 'Open support' },
    { key: 'suspendedUsers', label: 'Suspended' },
];

const links = [
    { label: 'User management', target: 'AdminUsers' },
    { label: 'Content moderation', target: 'AdminPosts' },
    { label: 'Reports & support queue', target: 'AdminSubmissions' },
];

const AdminDashboardScreen = ({ navigation }: any) => {
    const { colors } = useTheme();
    const { canFetch } = useAdminGate();
    const [overview, setOverview] = useState<Record<string, number> | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const load = useCallback(async () => {
        if (!canFetch) return;

        setLoading(true);
        setError(null);
        try {
            setOverview(await getAdminOverview());
        } catch (err) {
            setError(formatErrorMessage(err, 'Failed to load admin overview.'));
        } finally {
            setLoading(false);
        }
    }, [canFetch]);

    useFocusEffect(useCallback(() => {
        void load();
    }, [load]));

    const retry = useCallback(() => {
        setOverview(null);
        void load();
    }, [load]);

    return (
        <AdminGuard navigation={navigation}>
            <AppScreen>
                <ScreenHeader title="Admin" onBack={() => navigation.goBack()} />
                <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                    <Text style={[styles.heading, { color: colors.text }]}>Progress overview</Text>
                    {error ? (
                        <View style={styles.state}>
                            <Text style={[styles.stateText, { color: colors.danger }]}>{error}</Text>
                            <TouchableOpacity
                                style={[styles.retry, { backgroundColor: colors.primary }]}
                                onPress={retry}
                                accessibilityRole="button"
                                accessibilityLabel="Retry loading admin overview"
                            >
                                <Text style={[styles.retryText, { color: colors.white }]}>Retry</Text>
                            </TouchableOpacity>
                        </View>
                    ) : !overview || loading ? (
                        <ActivityIndicator color={colors.primary} style={styles.loader} />
                    ) : (
                        <View style={styles.grid}>
                            {cards.map((card) => (
                                <View key={card.key} style={[styles.card, { backgroundColor: colors.cardSoft, borderColor: colors.borderSoft }]}>
                                    <Text style={[styles.cardValue, { color: colors.primary }]}>{overview[card.key] ?? 0}</Text>
                                    <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>{card.label}</Text>
                                </View>
                            ))}
                        </View>
                    )}

                    <Text style={[styles.heading, { color: colors.text }]}>Moderation</Text>
                    {links.map((link) => (
                        <TouchableOpacity
                            key={link.target}
                            style={[styles.link, { backgroundColor: colors.cardSoft, borderColor: colors.borderSoft }]}
                            onPress={() => navigation.navigate(link.target)}
                            accessibilityRole="link"
                            accessibilityLabel={`Open ${link.label}`}
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                        >
                            <Text style={[styles.linkText, { color: colors.text }]}>{link.label}</Text>
                            <Text style={{ color: colors.primary, fontSize: 20 }}>›</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </AppScreen>
        </AdminGuard>
    );
};

const styles = StyleSheet.create({
    content: { padding: 16, paddingBottom: 40 },
    heading: { fontSize: 18, fontWeight: '800', marginTop: 12, marginBottom: 12 },
    loader: { marginVertical: 32 },
    state: { alignItems: 'center', paddingVertical: 24, gap: 12 },
    stateText: { textAlign: 'center', fontSize: 14 },
    retry: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 },
    retryText: { fontWeight: '700' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    card: { width: '47%', borderRadius: 14, borderWidth: 1, padding: 16, minHeight: 90, justifyContent: 'center' },
    cardValue: { fontSize: 26, fontWeight: '800' },
    cardLabel: { fontSize: 12, marginTop: 4, textTransform: 'uppercase' },
    link: { borderRadius: 14, borderWidth: 1, padding: 16, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    linkText: { fontWeight: '700' },
});

export default AdminDashboardScreen;
