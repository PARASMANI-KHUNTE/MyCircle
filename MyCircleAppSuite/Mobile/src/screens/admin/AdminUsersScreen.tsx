import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import AdminGuard from '../../components/admin/AdminGuard';
import AppScreen from '../../components/layout/AppScreen';
import ScreenHeader from '../../components/layout/ScreenHeader';
import { useTheme } from '../../context/ThemeContext';
import { useAdminGate } from '../../hooks/useAdminGate';
import { useAdminList } from '../../hooks/useAdminList';
import { useConfirmDialog } from '../../hooks/useConfirmDialog';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { listAdminUsers, updateUserStatus } from '../../services/adminService';
import { ACCESSIBILITY_HIT_SLOP, COMPACT_HIT_SLOP } from '../../utils/accessibility';

const statusActions = [
    { status: 'active', label: 'Restore', destructive: false },
    { status: 'suspended', label: 'Suspend', destructive: true },
    { status: 'banned', label: 'Ban', destructive: true },
] as const;

const AdminUsersScreen = ({ navigation }: any) => {
    const { colors } = useTheme();
    const { canFetch, currentUser } = useAdminGate();
    const { confirm, dialog } = useConfirmDialog();
    const [searchInput, setSearchInput] = useState('');
    const query = useDebouncedValue(searchInput, 300);

    const fetcher = useCallback(async ({ page, limit }: { page: number; limit: number }) => {
        const result = await listAdminUsers({ page, limit, q: query });
        return { items: result.users || [], totalPages: result.totalPages || 1 };
    }, [query]);

    const {
        items: users,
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
        errorLabel: 'Failed to load users.',
        reloadKey: query,
    });

    const changeStatus = (item: any, status: 'active' | 'suspended' | 'banned', label: string) => {
        confirm({
            title: `${label} user`,
            message: `${label} ${item.displayName || item.email}? They will lose access until restored.`,
            confirmText: label,
            isDestructive: status !== 'active',
            onConfirm: async () => {
                await updateUserStatus(item._id, status);
                await refresh();
            },
        });
    };

    return (
        <AdminGuard navigation={navigation}>
            <AppScreen>
                <ScreenHeader title="Users" onBack={() => navigation.goBack()} />
                <View style={styles.searchRow}>
                    <TextInput
                        value={searchInput}
                        onChangeText={(text) => { setSearchInput(text); setPage(1); }}
                        placeholder="Search name or email"
                        placeholderTextColor={colors.textMuted}
                        accessibilityLabel="Search users by name or email"
                        style={[styles.search, { backgroundColor: colors.cardSoft, borderColor: colors.borderSoft, color: colors.text }]}
                    />
                </View>
                {error ? (
                    <View style={styles.state}>
                        <Text style={[styles.stateText, { color: colors.danger }]}>{error}</Text>
                        <TouchableOpacity
                            style={[styles.retry, { backgroundColor: colors.primary }]}
                            onPress={retry}
                            accessibilityRole="button"
                            accessibilityLabel="Retry loading users"
                        >
                            <Text style={[styles.retryText, { color: colors.white }]}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : loading ? (
                    <ActivityIndicator color={colors.primary} style={styles.loader} />
                ) : (
                    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                        {users.map((item) => {
                            const isSelf = !!currentUser && String(item._id) === String(currentUser._id || currentUser.id);
                            return (
                                <View key={item._id} style={[styles.card, { backgroundColor: colors.cardSoft, borderColor: colors.borderSoft }]}>
                                    <Text style={[styles.name, { color: colors.text }]}>{item.displayName || 'Unnamed user'}</Text>
                                    <Text style={[styles.email, { color: colors.textSecondary }]}>{item.email}</Text>
                                    <View style={styles.badgeRow}>
                                        <Text style={[styles.badge, { color: colors.textSecondary, borderColor: colors.borderSoft }]}>{item.role}</Text>
                                        <Text style={[styles.badge, { color: item.accountStatus === 'active' ? colors.primary : colors.danger, borderColor: colors.borderSoft }]}>
                                            {item.accountStatus || 'active'}
                                        </Text>
                                    </View>
                                    {isSelf ? (
                                        <Text style={[styles.selfNote, { color: colors.textMuted }]}>You cannot change your own account.</Text>
                                    ) : (
                                        <View style={styles.actions}>
                                            {statusActions
                                                .filter((action) => action.status !== (item.accountStatus || 'active'))
                                                .map((action) => (
                                                    <TouchableOpacity
                                                        key={action.status}
                                                        style={[styles.action, { borderColor: colors.borderSoft, backgroundColor: action.destructive ? colors.dangerSoft : colors.backdrop }]}
                                                        onPress={() => changeStatus(item, action.status, action.label)}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`${action.label} ${item.displayName || 'user'}`}
                                                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                                                    >
                                                        <Text style={{ color: action.destructive ? colors.danger : colors.text, fontSize: 12, fontWeight: '700' }}>{action.label}</Text>
                                                    </TouchableOpacity>
                                                ))}
                                        </View>
                                    )}
                                </View>
                            );
                        })}
                        {users.length === 0 && <Text style={[styles.empty, { color: colors.textSecondary }]}>No users found.</Text>}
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
    searchRow: { paddingHorizontal: 16 },
    search: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
    loader: { marginTop: 40 },
    state: { alignItems: 'center', paddingTop: 48, gap: 12 },
    stateText: { textAlign: 'center', fontSize: 14 },
    retry: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 },
    retryText: { fontWeight: '700' },
    content: { padding: 16, paddingBottom: 40 },
    card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 },
    name: { fontWeight: '800', fontSize: 16 },
    email: { fontSize: 12, marginTop: 2 },
    badgeRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
    badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, fontSize: 11, textTransform: 'capitalize' },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    action: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
    selfNote: { marginTop: 10, fontSize: 12 },
    empty: { textAlign: 'center', marginTop: 30 },
    pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    pageButton: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
});

export default AdminUsersScreen;
