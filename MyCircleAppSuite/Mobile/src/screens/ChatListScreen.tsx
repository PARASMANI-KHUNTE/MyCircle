import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, Image, ActivityIndicator, RefreshControl, StyleSheet, StatusBar } from 'react-native';
import { Alert } from '../utils/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import { ArrowLeft, MessageCircle, ChevronRight, CheckSquare, Square, X, Trash2, CheckCheck } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { usePagedList } from '../hooks/usePagedList';
import PaginationFooter from '../components/ui/PaginationFooter';
import {
    resolveOtherParticipant,
    resolvePresenceOverride,
    type PresenceOverrides,
} from '../utils/chatPresence';
import { ACCESSIBILITY_HIT_SLOP, accessibilityState } from '../utils/accessibility';
import { resolveAvatarUri } from '../utils/profileData';

const ChatListScreen = ({ navigation }: any) => {
    const { colors, isDark } = useTheme();
    const auth = useAuth() as any;
    const { socket } = useSocket() as any;
    const {
        items: conversations,
        loading,
        loadingMore,
        refreshing,
        error,
        hasMore,
        refresh: fetchConversations,
        sync: syncConversations,
        loadMore,
    } = usePagedList<any>({
        endpoint: '/chat/conversations',
        limit: 25,
        errorLabel: 'Failed to load conversations',
        getItemId: (conversation) => String(conversation._id),
    });
    
    // Selection state
    const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
    const [isSelectionMode, setIsSelectionMode] = useState(false);

    const [typingUsers, setTypingUsers] = useState<{ [key: string]: boolean }>({});
    const [presenceOverrides, setPresenceOverrides] = useState<PresenceOverrides>({});

    // Refresh conversations when screen gains focus
    useFocusEffect(
        React.useCallback(() => {
            fetchConversations();
        }, [fetchConversations])
    );

    useEffect(() => {
        if (!socket) return;

        const handleNewMessage = () => {
            syncConversations();
        };

        const handleMessagesRead = () => {
            syncConversations();
        };

        const handleTypingStart = (data: any) => {
            setTypingUsers(prev => ({ ...prev, [data.conversationId]: true }));
        };

        const handleTypingStop = (data: any) => {
            setTypingUsers(prev => ({ ...prev, [data.conversationId]: false }));
        };

        const handleUserOnline = (userId: any) => {
            if (userId) setPresenceOverrides(prev => ({ ...prev, [String(userId)]: true }));
        };

        const handleUserOffline = (userId: any) => {
            if (userId) setPresenceOverrides(prev => ({ ...prev, [String(userId)]: false }));
        };

        socket.on('receive_message', handleNewMessage);
        socket.on('messages_read', handleMessagesRead);
        socket.on('user_typing', handleTypingStart);
        socket.on('user_stop_typing', handleTypingStop);
        socket.on('user_online', handleUserOnline);
        socket.on('user_offline', handleUserOffline);

        return () => {
            socket.off('receive_message', handleNewMessage);
            socket.off('messages_read', handleMessagesRead);
            socket.off('user_typing', handleTypingStart);
            socket.off('user_stop_typing', handleTypingStop);
            socket.off('user_online', handleUserOnline);
            socket.off('user_offline', handleUserOffline);
        };
    }, [socket, syncConversations]);

    const toggleSelection = (id: string) => {
        const newSelected = new Set(selectedItems);
        if (newSelected.has(id)) {
            newSelected.delete(id);
        } else {
            newSelected.add(id);
        }
        setSelectedItems(newSelected);

        if (newSelected.size === 0) {
            setIsSelectionMode(false);
        }
    };

    const enterSelectionMode = (id: string) => {
        setIsSelectionMode(true);
        setSelectedItems(new Set([id]));
    };

    const exitSelectionMode = () => {
        setIsSelectionMode(false);
        setSelectedItems(new Set());
    };

    const handleBulkDelete = () => {
        if (selectedItems.size === 0) return;

        Alert.alert(
            "Delete Conversations",
            `Delete ${selectedItems.size} conversation${selectedItems.size > 1 ? 's' : ''}?`,
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: async () => {
                        const ids = Array.from(selectedItems);
                        const results = await Promise.allSettled(
                            ids.map(id => api.delete(`/chat/conversation/${id}`))
                        );
                        const failedIds = results
                            .map((result, index) => result.status === 'rejected' ? ids[index] : null)
                            .filter((id): id is string => Boolean(id));

                        await fetchConversations();

                        if (failedIds.length > 0) {
                            setSelectedItems(new Set(failedIds));
                            setIsSelectionMode(true);
                            const hasMissingEndpoint = results.some(result =>
                                result.status === 'rejected' && result.reason?.response?.status === 404
                            );
                            Alert.alert(
                                hasMissingEndpoint ? 'Feature Not Available' : 'Partial Delete',
                                hasMissingEndpoint
                                    ? 'Delete conversation feature is coming soon.'
                                    : `${ids.length - failedIds.length} deleted. ${failedIds.length} could not be deleted and are still selected.`
                            );
                            return;
                        }

                        exitSelectionMode();
                    }
                }
            ]
        );
    };

    const handleMarkAsRead = async () => {
        const ids = Array.from(selectedItems);
        if (ids.length === 0) return;

        const results = await Promise.allSettled(
            ids.map(id => api.put(`/chat/read/${id}`))
        );
        const failedIds = results
            .map((result, index) => result.status === 'rejected' ? ids[index] : null)
            .filter((id): id is string => Boolean(id));

        await fetchConversations();

        if (failedIds.length > 0) {
            setSelectedItems(new Set(failedIds));
            setIsSelectionMode(true);
            Alert.alert(
                'Partial Update',
                `${ids.length - failedIds.length} marked as read. ${failedIds.length} could not be updated and are still selected.`
            );
            return;
        }

        exitSelectionMode();
    };

    const renderItem = ({ item, index }: { item: any, index: number }) => {
        const currentUserId = auth?.user?._id?.toString?.() || auth?.user?.id?.toString?.();
        const otherUser = resolveOtherParticipant(item.participants, currentUserId);
        const isOtherUserOnline = resolvePresenceOverride(otherUser, presenceOverrides);
        const lastMsg = item.lastMessage;
        const hasUnread = item.unreadCount > 0;
        const isSelected = selectedItems.has(item._id);

        const Content = (
            <Animated.View entering={FadeInDown.delay(index * 100).springify()}>
                <TouchableOpacity
                    onPress={() => {
                        if (isSelectionMode) {
                            toggleSelection(item._id);
                        } else {
                            navigation.navigate('ChatWindow', { conversation: item });
                        }
                    }}
                    onLongPress={() => enterSelectionMode(item._id)}
                    delayLongPress={300}
                    accessibilityRole="button"
                    accessibilityLabel={`Conversation with ${otherUser?.displayName || 'community member'}${hasUnread ? `, ${item.unreadCount} unread messages` : ''}${isSelectionMode ? isSelected ? ', selected' : ', not selected' : ''}`}
                    accessibilityState={isSelectionMode ? accessibilityState(isSelected) : undefined}
                    activeOpacity={0.7}
                    style={styles.conversationItemWrapper}
                >
                    <View style={[
                        styles.conversationCard, 
                        { backgroundColor: colors.card, borderColor: colors.borderSoft },
                        hasUnread ? styles.unreadCard : {},
                        isSelected ? styles.selectedCard : {}
                    ]}>
                        <View style={styles.conversationItemInner}>
                            {isSelectionMode && (
                                <View style={styles.checkboxContainer}>
                                    {isSelected ? (
                                        <CheckSquare size={24} color={colors.primary} />
                                    ) : (
                                        <Square size={24} color={colors.textSecondary} />
                                    )}
                                </View>
                            )}
                            <View style={styles.avatarWrapper}>
                                <Image
                                    source={{ uri: resolveAvatarUri(otherUser?.avatar, undefined, otherUser?.displayName) }}
                                    style={styles.avatar}
                                />
                                {isOtherUserOnline && <View style={styles.activeIndicator} />}
                            </View>

                            <View style={styles.contentContainer}>
                                <View style={styles.nameRow}>
                                    <Text style={[styles.userName, { color: colors.text }, hasUnread && styles.unreadText]}>{otherUser?.displayName}</Text>
                                    <Text style={[styles.timeText, { color: colors.textSecondary }]}>
                                        {item.updatedAt ? new Date(item.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                                    </Text>
                                </View>

                                {typingUsers[item._id] ? (
                                    <Text style={styles.typingIndicator} numberOfLines={1}>
                                        Typing...
                                    </Text>
                                ) : (
                                    <View style={styles.messageRow}>
                                        <Text style={[styles.lastMessage, { color: colors.textSecondary }, hasUnread && styles.unreadMessageText]} numberOfLines={1}>
                                            {lastMsg ? lastMsg.text : 'Start a conversation'}
                                        </Text>
                                        {hasUnread && (
                                            <View style={styles.unreadCountBadge}>
                                                <Text style={styles.unreadCountText}>{item.unreadCount}</Text>
                                            </View>
                                        )}
                                    </View>
                                )}
                            </View>
                            {!isSelectionMode && <ChevronRight size={18} color={colors.textSecondary} />}
                        </View>
                    </View>
                </TouchableOpacity>
            </Animated.View>
        );

        return Content;
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
            
            {/* Modern Gradient Background */}
            <View pointerEvents="none" style={styles.backgroundGradient}>
                <View style={[styles.gradientLayer, { backgroundColor: colors.gradientStart }]} />
                <View style={[styles.gradientLayer, { backgroundColor: colors.gradientMiddle, opacity: isDark ? 0.8 : 0.45 }]} />
                <View style={[styles.gradientLayer, { backgroundColor: colors.gradientEnd, opacity: isDark ? 0.6 : 0.32 }]} />
            </View>

            {/* Header */}
            {isSelectionMode ? (
                <View style={styles.header}>
                    <View style={styles.selectionHeader}>
                        <TouchableOpacity
                            onPress={exitSelectionMode}
                            accessibilityRole="button"
                            accessibilityLabel="Cancel selection"
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                            style={[styles.backButton, { backgroundColor: colors.card, borderColor: colors.borderSoft }]}
                        >
                            <X color={colors.text} size={24} />
                        </TouchableOpacity>
                        <Text style={[styles.headerTitle, { color: colors.text }]}>{selectedItems.size} Selected</Text>
                        <View style={styles.selectionActions}>
                            <TouchableOpacity
                                testID="chat-mark-read-button"
                                onPress={handleMarkAsRead}
                                accessibilityRole="button"
                                accessibilityLabel="Mark selected conversations as read"
                                hitSlop={ACCESSIBILITY_HIT_SLOP}
                                style={styles.actionButton}
                            >
                                <CheckCheck size={22} color="#10b981" />
                            </TouchableOpacity>
                            <TouchableOpacity
                                testID="chat-delete-button"
                                onPress={handleBulkDelete}
                                accessibilityRole="button"
                                accessibilityLabel="Delete selected conversations"
                                hitSlop={ACCESSIBILITY_HIT_SLOP}
                                style={styles.actionButton}
                            >
                                <Trash2 size={22} color="#ef4444" />
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            ) : (
                <Animated.View entering={FadeInDown.delay(100).duration(600).springify()} style={styles.header}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                        style={[styles.backButton, { backgroundColor: colors.card, borderColor: colors.borderSoft }]}
                    >
                        <ArrowLeft color={colors.text} size={24} />
                    </TouchableOpacity>
                    <Text style={[styles.headerTitle, { color: colors.text }]}>Messages</Text>
                </Animated.View>
            )}

            {loading && conversations.length === 0 ? (
                <View style={styles.loadingContainer}>
                    <ActivityIndicator color={colors.primary} size="large" />
                </View>
            ) : error && conversations.length === 0 ? (
                <View style={styles.loadingContainer}>
                    <Text testID="chat-list-error" style={[styles.emptyText, { color: colors.danger, marginBottom: 12 }]}>{error}</Text>
                    <TouchableOpacity
                        testID="chat-list-retry-button"
                        onPress={fetchConversations}
                        accessibilityRole="button"
                        accessibilityLabel="Retry loading conversations"
                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                        style={styles.retryButton}
                    >
                        <Text style={styles.retryButtonText}>Retry</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <React.Fragment>
                    {error && conversations.length > 0 && (
                        <View testID="chat-list-refresh-error" style={styles.refreshErrorBanner}>
                            <Text style={[styles.refreshErrorText, { color: colors.danger }]}>{error}</Text>
                            <TouchableOpacity
                                testID="chat-list-refresh-retry"
                                onPress={fetchConversations}
                                accessibilityRole="button"
                                accessibilityLabel="Retry refreshing conversations"
                                hitSlop={ACCESSIBILITY_HIT_SLOP}
                                style={styles.retryButton}
                            >
                                <Text style={styles.retryButtonText}>Retry</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                    <FlatList
                        data={conversations}
                        keyExtractor={item => (item as any)._id}
                        renderItem={renderItem}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                        refreshControl={
                            <RefreshControl refreshing={refreshing} onRefresh={fetchConversations} tintColor={colors.primary} />
                        }
                        onEndReached={() => {
                            if (hasMore && !loadingMore && !error) void loadMore();
                        }}
                        onEndReachedThreshold={0.5}
                        ListFooterComponent={
                            <PaginationFooter
                                loading={loadingMore}
                                error={conversations.length > 0 ? error : null}
                                hasMore={hasMore}
                                showEnd={conversations.length > 0}
                                onRetry={() => void loadMore()}
                            />
                        }
                        ListEmptyComponent={
                            <View style={styles.emptyContainer}>
                                <View style={[styles.emptyIconWrapper, { backgroundColor: colors.primary + '1a' }]}>
                                    <MessageCircle size={48} color={colors.primary} />
                                </View>
                                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No conversations yet.</Text>
                            </View>
                        }
                    />
                </React.Fragment>
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0a0a0a',
    },
    backgroundGradient: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    gradientLayer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 12,
        zIndex: 10,
    },
    backButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.2)',
        marginRight: 16,
    },
    headerTitle: {
        fontSize: 28,
        fontWeight: '800',
        color: '#ffffff',
        letterSpacing: -0.5,
    },
    listContent: {
        paddingHorizontal: 16,
        paddingBottom: 40,
    },
    conversationItemWrapper: {
        marginBottom: 12,
    },
    conversationCard: {
        padding: 16,
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        borderRadius: 16,
    },
    unreadCard: {
        borderColor: 'rgba(175, 37, 244, 0.3)',
        backgroundColor: 'rgba(175, 37, 244, 0.05)',
    },
    conversationItemInner: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatarWrapper: {
        position: 'relative',
    },
    avatar: {
        width: 64,
        height: 64,
        borderRadius: 32,
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.1)',
    },
    activeIndicator: {
        position: 'absolute',
        bottom: 2,
        right: 2,
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: '#10b981',
        borderWidth: 3,
        borderColor: '#0a0a0a',
    },
    contentContainer: {
        flex: 1,
        marginLeft: 16,
    },
    nameRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    userName: {
        fontWeight: '700',
        fontSize: 18,
        color: '#ffffff',
    },
    unreadText: {
        color: '#af25f4',
    },
    timeText: {
        fontSize: 12,
        color: '#64748b',
    },
    messageRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    lastMessage: {
        fontSize: 14,
        color: '#94a3b8',
        flex: 1,
        marginRight: 8,
    },
    unreadMessageText: {
        color: '#ffffff',
        fontWeight: '600',
    },
    unreadCountBadge: {
        backgroundColor: '#af25f4',
        borderRadius: 12,
        minWidth: 24,
        height: 24,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 6,
        shadowColor: '#af25f4',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.5,
        shadowRadius: 10,
    },
    unreadCountText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
    typingIndicator: {
        fontSize: 14,
        color: '#af25f4',
        fontWeight: '700',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    refreshErrorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        marginHorizontal: 16,
        marginTop: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#ef444444',
    },
    refreshErrorText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
    },
    retryButton: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: '#af25f4',
    },
    retryButtonText: {
        color: '#ffffff',
        fontWeight: '700',
    },
    emptyContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 100,
    },
    emptyIconWrapper: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: 'rgba(175, 37, 244, 0.1)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    emptyText: {
        color: '#94a3b8',
        fontSize: 16,
        fontWeight: '500',
    },
    // Selection styles
    selectedCard: {
        borderColor: '#af25f4',
        backgroundColor: 'rgba(175, 37, 244, 0.15)',
    },
    checkboxContainer: {
        marginRight: 12,
    },
    selectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    selectionActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    actionButton: {
        padding: 8,
        borderRadius: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
    },
});

export default ChatListScreen;
