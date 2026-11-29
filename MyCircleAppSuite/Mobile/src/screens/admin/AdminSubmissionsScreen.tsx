import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import AdminGuard from '../../components/admin/AdminGuard';
import AppScreen from '../../components/layout/AppScreen';
import ScreenHeader from '../../components/layout/ScreenHeader';
import { useTheme } from '../../context/ThemeContext';
import { useAdminGate } from '../../hooks/useAdminGate';
import { useAdminList } from '../../hooks/useAdminList';
import { useConfirmDialog } from '../../hooks/useConfirmDialog';
import { listAdminSubmissions, updateSupportSubmission } from '../../services/adminService';
import { ACCESSIBILITY_HIT_SLOP, COMPACT_HIT_SLOP } from '../../utils/accessibility';

const types = ['report', 'help', 'feedback'] as const;
const statuses = ['open', 'in_progress', 'resolved', 'dismissed'] as const;

const AdminSubmissionsScreen = ({ navigation }: any) => {
    const { colors } = useTheme();
    const { canFetch } = useAdminGate();
    const { confirm, dialog } = useConfirmDialog();
    const [type, setType] = useState<string>('');
    const [responses, setResponses] = useState<Record<string, string>>({});

    const fetcher = useCallback(async ({ page, limit }: { page: number; limit: number }) => {
        const result = await listAdminSubmissions({ page, limit, ...(type ? { type } : {}) });
        return { items: result.submissions || [], totalPages: result.totalPages || 1 };
    }, [type]);

    const {
        items: submissions,
        page,
        totalPages,
        loading,
        error,
        setPage,
        retry,
        refresh,
    } = useAdminList<any>({
        canFetch,
        fetcher,
        errorLabel: 'Failed to load submissions.',
        reloadKey: type,
    });

    const update = (item: any, status: typeof statuses[number]) => {
        const apply = async () => {
            await updateSupportSubmission(item._id, {
                status,
                response: responses[item._id] ?? item.response ?? '',
            });
            await refresh();
            setResponses((current) => {
                const next = { ...current };
                delete next[item._id];
                return next;
            });
        };

        if (['resolved', 'dismissed'].includes(status)) {
            confirm({
                title: `${status === 'resolved' ? 'Resolve' : 'Dismiss'} submission`,
                message: `Mark this ${item.type} as ${status.replace('_', ' ')}?`,
                confirmText: status === 'resolved' ? 'Resolve' : 'Dismiss',
                isDestructive: status === 'dismissed',
                onConfirm: apply,
            });
            return;
        }
        void apply();
    };

    return (
        <AdminGuard navigation={navigation}>
            <AppScreen>
                <ScreenHeader title="Reports & support" onBack={() => navigation.goBack()} />
                <View style={styles.filters}>
                    <TouchableOpacity
                        onPress={() => { setType(''); setPage(1); }}
                        style={[styles.filter, { borderColor: colors.borderSoft, backgroundColor: !type ? colors.primary : colors.cardSoft }]}
                        accessibilityRole="tab"
                        accessibilityLabel="Show all submissions"
                        accessibilityState={{ selected: !type }}
                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                    >
                        <Text style={{ color: !type ? colors.white : colors.text, fontSize: 12, fontWeight: '700' }}>All</Text>
                    </TouchableOpacity>
                    {types.map((option) => (
                        <TouchableOpacity
                            key={option}
                            onPress={() => { setType(option); setPage(1); }}
                            style={[styles.filter, { borderColor: colors.borderSoft, backgroundColor: type === option ? colors.primary : colors.cardSoft }]}
                            accessibilityRole="tab"
                            accessibilityLabel={`Filter submissions by ${option}`}
                            accessibilityState={{ selected: type === option }}
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                        >
                            <Text style={{ color: type === option ? colors.white : colors.text, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' }}>
                                {option}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>
                {error ? (
                    <View style={styles.state}>
                        <Text style={[styles.stateText, { color: colors.danger }]}>{error}</Text>
                        <TouchableOpacity
                            style={[styles.retry, { backgroundColor: colors.primary }]}
                            onPress={retry}
                            accessibilityRole="button"
                            accessibilityLabel="Retry loading submissions"
                        >
                            <Text style={[styles.retryText, { color: colors.white }]}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : loading ? (
                    <ActivityIndicator color={colors.primary} style={styles.loader} />
                ) : (
                    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                        {submissions.map((item) => (
                            <View key={item._id} style={[styles.card, { backgroundColor: colors.cardSoft, borderColor: colors.borderSoft }]}>
                                <View style={styles.badgeRow}>
                                    <Text style={[styles.badge, { color: colors.text, borderColor: colors.borderSoft, textTransform: 'capitalize' }]}>{item.type}</Text>
                                    <Text style={[styles.badge, { color: colors.primary, borderColor: colors.borderSoft }]}>{item.status.replace('_', ' ')}</Text>
                                    <Text style={[styles.time, { color: colors.textMuted }]}>{new Date(item.createdAt).toLocaleDateString()}</Text>
                                </View>
                                <Text style={[styles.message, { color: colors.text }]}>{item.message}</Text>
                                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                                    From: {item.reporter?.displayName || item.reporter?.email || 'Unknown'}
                                </Text>
                                <TextInput
                                    value={responses[item._id] ?? item.response ?? ''}
                                    onChangeText={(text) => setResponses((current) => ({ ...current, [item._id]: text }))}
                                    placeholder="Optional response"
                                    placeholderTextColor={colors.textMuted}
                                    accessibilityLabel="Optional response to submission"
                                    style={[styles.input, { borderColor: colors.borderSoft, color: colors.text, backgroundColor: colors.backdrop }]}
                                />
                                <View style={styles.actions}>
                                    {statuses
                                        .filter((status) => status !== item.status)
                                        .map((status) => (
                                            <TouchableOpacity
                                                key={status}
                                                onPress={() => update(item, status)}
                                                style={[styles.action, { borderColor: colors.borderSoft }]}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Mark submission ${status.replace('_', ' ')}`}
                                                hitSlop={ACCESSIBILITY_HIT_SLOP}
                                            >
                                                <Text style={{ color: colors.text, fontSize: 11, textTransform: 'capitalize' }}>{status.replace('_', ' ')}</Text>
                                            </TouchableOpacity>
                                        ))}
                                </View>
                            </View>
                        ))}
                        {submissions.length === 0 && <Text style={[styles.empty, { color: colors.textSecondary }]}>No submissions found.</Text>}
                        <View style={styles.pagination}>
                            <TouchableOpacity
                                disabled={page <= 1}
                                onPress={() => setPage(page - 1)}
                                style={[styles.pageButton, { borderColor: colors.borderSoft, opacity: page <= 1 ? 0.4 : 1 }]}
                                accessibilityRole="button"
                                accessibilityLabel="Previous page"
                                accessibilityState={{ disabled: page <= 1 }}
                                hitSlop={COMPACT_HIT_SLOP}
                            >
                                <Text style={{ color: colors.text }}>Prev</Text>
                            </TouchableOpacity>
                            <Text style={{ color: colors.textSecondary }}>{page} / {totalPages}</Text>
                            <TouchableOpacity
                                disabled={page >= totalPages}
                                onPress={() => setPage(page + 1)}
                                style={[styles.pageButton, { borderColor: colors.borderSoft, opacity: page >= totalPages ? 0.4 : 1 }]}
                                accessibilityRole="button"
                                accessibilityLabel="Next page"
                                accessibilityState={{ disabled: page >= totalPages }}
                                hitSlop={COMPACT_HIT_SLOP}
                            >
                                <Text style={{ color: colors.text }}>Next</Text>
                            </TouchableOpacity>
                        </View>
                    </ScrollView>
                )}
                {dialog}
            </AppScreen>
        </AdminGuard>
    );
};

const styles = StyleSheet.create({
    filters: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingTop: 8 },
    filter: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingVertical: 8 },
    loader: { marginTop: 40 },
    state: { alignItems: 'center', paddingTop: 48, gap: 12 },
    stateText: { textAlign: 'center', fontSize: 14 },
    retry: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 },
    retryText: { fontWeight: '700' },
    content: { padding: 16, paddingBottom: 40 },
    card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, fontSize: 11 },
    time: { marginLeft: 'auto', fontSize: 11 },
    message: { marginTop: 10, lineHeight: 20 },
    meta: { fontSize: 12, marginTop: 6 },
    input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginTop: 10, fontSize: 13 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
    action: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
    empty: { textAlign: 'center', marginTop: 30 },
    pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    pageButton: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
});

export default AdminSubmissionsScreen;
