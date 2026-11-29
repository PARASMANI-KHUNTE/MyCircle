import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import AdminGuard from '../../components/admin/AdminGuard';
import AppScreen from '../../components/layout/AppScreen';
import ScreenHeader from '../../components/layout/ScreenHeader';
import { useTheme } from '../../context/ThemeContext';
import { useAdminGate } from '../../hooks/useAdminGate';
import { useAdminList } from '../../hooks/useAdminList';
import { useConfirmDialog } from '../../hooks/useConfirmDialog';
import { listAdminPosts, updatePostModeration } from '../../services/adminService';
import { ACCESSIBILITY_HIT_SLOP, COMPACT_HIT_SLOP } from '../../utils/accessibility';

const filters = ['visible', 'hidden', 'removed'] as const;
const actions = [
    { status: 'visible', label: 'Restore', destructive: false },
    { status: 'hidden', label: 'Hide', destructive: true },
    { status: 'removed', label: 'Remove', destructive: true },
] as const;

const AdminPostsScreen = ({ navigation }: any) => {
    const { colors } = useTheme();
    const { canFetch } = useAdminGate();
    const { confirm, dialog } = useConfirmDialog();
    const [filter, setFilter] = useState<string>('visible');

    const fetcher = useCallback(async ({ page, limit }: { page: number; limit: number }) => {
        const result = await listAdminPosts({ page, limit, moderationStatus: filter });
        return { items: result.posts || [], totalPages: result.totalPages || 1 };
    }, [filter]);

    const {
        items: posts,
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
        errorLabel: 'Failed to load posts.',
        reloadKey: filter,
    });

    const changeStatus = (post: any, status: 'visible' | 'hidden' | 'removed', label: string) => {
        confirm({
            title: `${label} post`,
            message: `${label} "${post.title}"? This changes what other users can see.`,
            confirmText: label,
            isDestructive: status !== 'visible',
            onConfirm: async () => {
                await updatePostModeration(post._id, status);
                await refresh();
            },
        });
    };

    return (
        <AdminGuard navigation={navigation}>
            <AppScreen>
                <ScreenHeader title="Content moderation" onBack={() => navigation.goBack()} />
                <View style={styles.filters}>
                    {filters.map((option) => (
                        <TouchableOpacity
                            key={option}
                            onPress={() => { setFilter(option); setPage(1); }}
                            accessibilityRole="tab"
                            accessibilityLabel={`Filter posts by ${option}`}
                            accessibilityState={{ selected: filter === option }}
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                            style={[
                                styles.filter,
                                { borderColor: colors.borderSoft, backgroundColor: filter === option ? colors.primary : colors.cardSoft },
                            ]}
                        >
                            <Text style={{ color: filter === option ? colors.white : colors.text, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' }}>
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
                            accessibilityLabel="Retry loading posts"
                        >
                            <Text style={[styles.retryText, { color: colors.white }]}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : loading ? (
                    <ActivityIndicator color={colors.primary} style={styles.loader} />
                ) : (
                    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                        {posts.map((post) => (
                            <View key={post._id} style={[styles.card, { backgroundColor: colors.cardSoft, borderColor: colors.borderSoft }]}>
                                <Text style={[styles.title, { color: colors.text }]}>{post.title}</Text>
                                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                                    {post.user?.displayName || 'Unknown author'} · {post.type} · {post.status}
                                </Text>
                                <Text style={[styles.description, { color: colors.textSecondary }]} numberOfLines={3}>{post.description}</Text>
                                <View style={styles.actions}>
                                    {actions
                                        .filter((action) => action.status !== (post.moderationStatus || 'visible'))
                                        .map((action) => (
                                            <TouchableOpacity
                                                key={action.status}
                                                style={[styles.action, { borderColor: colors.borderSoft, backgroundColor: action.destructive ? colors.dangerSoft : colors.backdrop }]}
                                                onPress={() => changeStatus(post, action.status, action.label)}
                                                accessibilityRole="button"
                                                accessibilityLabel={`${action.label} post ${post.title}`}
                                                hitSlop={ACCESSIBILITY_HIT_SLOP}
                                            >
                                                <Text style={{ color: action.destructive ? colors.danger : colors.text, fontSize: 12, fontWeight: '700' }}>{action.label}</Text>
                                            </TouchableOpacity>
                                        ))}
                                </View>
                            </View>
                        ))}
                        {posts.length === 0 && <Text style={[styles.empty, { color: colors.textSecondary }]}>No posts found.</Text>}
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
    filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8 },
    filter: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingVertical: 8 },
    loader: { marginTop: 40 },
    state: { alignItems: 'center', paddingTop: 48, gap: 12 },
    stateText: { textAlign: 'center', fontSize: 14 },
    retry: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 },
    retryText: { fontWeight: '700' },
    content: { padding: 16, paddingBottom: 40 },
    card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 },
    title: { fontWeight: '800', fontSize: 16 },
    meta: { fontSize: 12, marginTop: 3 },
    description: { fontSize: 13, marginTop: 8, lineHeight: 18 },
    actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
    action: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
    empty: { textAlign: 'center', marginTop: 30 },
    pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    pageButton: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
});

export default AdminPostsScreen;
