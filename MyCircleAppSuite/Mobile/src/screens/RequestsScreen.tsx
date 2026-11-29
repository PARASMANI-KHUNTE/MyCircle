import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import type { AppColors } from '../theme/theme';
import { View, Text, FlatList, TouchableOpacity, Image, ActivityIndicator, StyleSheet, StatusBar } from 'react-native';
import { Alert, Linking } from 'react-native';
import api from '../services/api';
import { ensureConversationWithUser } from '../services/chat';
import { getCurrentLocation } from '../utils/location';
import { X, Check, MessageCircle, Trash2, BadgeCheck, MapPin, Navigation, Star, ArrowLeft } from 'lucide-react-native';
import { getAvatarUrl } from '../utils/avatar';
import { applyCompletionResult } from '../utils/requestState';
import RateRequestModal from '../components/ui/RateRequestModal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import ThemedAlert from '../components/ui/ThemedAlert';
import { useNotifications } from '../context/NotificationContext';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ACCESSIBILITY_HIT_SLOP } from '../utils/accessibility';

const RequestsScreen = ({ navigation }: any) => {
    const { colors, isDark } = useTheme();
    const [receivedRequests, setReceivedRequests] = useState<any[]>([]);
    const [sentRequests, setSentRequests] = useState<any[]>([]);
    const { notifications, markAsRead } = useNotifications();
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'received' | 'sent'>('received');
    const [ratingRequest, setRatingRequest] = useState<any | null>(null);
    const [alertConfig, setAlertConfig] = useState<{
        visible: boolean;
        title: string;
        message: string;
        confirmText: string;
        onConfirm: () => void;
        isDestructive: boolean;
    }>({
        visible: false,
        title: '',
        message: '',
        confirmText: 'Confirm',
        onConfirm: () => { },
        isDestructive: false,
    });

    const styles = useMemo(() => createStyles(colors), [colors]);
    const hasLoadedRef = useRef(false);
    const fetchSeqRef = useRef(0);
    const canGoBack = typeof navigation?.canGoBack === 'function' ? navigation.canGoBack() : false;

    const fetchRequests = useCallback(async () => {
        const seq = ++fetchSeqRef.current;
        if (!hasLoadedRef.current) setLoading(true);

        try {
            const [receivedRes, sentRes] = await Promise.all([
                api.get('/contacts/received'),
                api.get('/contacts/sent')
            ]);
            if (seq !== fetchSeqRef.current) return;

            setReceivedRequests(receivedRes.data);
            setSentRequests(sentRes.data);
            hasLoadedRef.current = true;
        } catch (error) {
            if (seq !== fetchSeqRef.current) return;

            console.error(error);
            setAlertConfig({
                visible: true,
                title: 'Error',
                message: 'Failed to fetch requests',
                confirmText: 'OK',
                isDestructive: false,
                onConfirm: () => setAlertConfig(prev => ({ ...prev, visible: false }))
            });
        } finally {
            if (seq === fetchSeqRef.current) setLoading(false);
        }
    }, []);

    // Fetching is tied only to focus. Notification reads live in their own
    // effect so a markAsRead state update can never refetch the request list.
    useFocusEffect(useCallback(() => {
        void fetchRequests();
    }, [fetchRequests]));

    useEffect(() => {
        const relatedNotifications = notifications.filter(n =>
            !n.read && (n.type === 'request' || n.type === 'approval' || n.type === 'request_received' || n.type === 'request_approved')
        );
        if (relatedNotifications.length === 0) return;

        relatedNotifications.forEach(n => { void markAsRead(n._id); });
    }, [notifications, markAsRead]);

    const handleBack = () => {
        if (canGoBack) {
            navigation.goBack();
            return;
        }
        navigation.reset?.({ index: 0, routes: [{ name: 'MainTabs' }] });
    };

    const handleAction = async (id: string, status: string) => {
        // Optimistic Update
        const previousReceived = [...receivedRequests];
        setReceivedRequests(prev => prev.map(req =>
            req._id === id ? { ...req, status } : req
        ));

        try {
            await api.put(`/contacts/${id}/status`, { status });
            // Success - no need to do anything as UI is already updated
        } catch (error) {
            console.error(error);
            // Rollback
            setReceivedRequests(previousReceived);
            setAlertConfig({
                visible: true,
                title: 'Error',
                message: 'Failed to update status',
                confirmText: 'OK',
                isDestructive: false,
                onConfirm: () => setAlertConfig(prev => ({ ...prev, visible: false }))
            });
        }
    };

    const handleDelete = (id: string, type: 'withdraw' | 'clear') => {
        setAlertConfig({
            visible: true,
            title: type === 'withdraw' ? 'Withdraw Request' : 'Clear Request',
            message: type === 'withdraw'
                ? 'Are you sure you want to withdraw this contact request?'
                : 'Are you sure you want to clear this request from your list?',
            confirmText: 'Delete',
            isDestructive: true,
            onConfirm: async () => {
                setAlertConfig(prev => ({ ...prev, visible: false }));
                try {
                    await api.delete(`/contacts/${id}`);
                    fetchRequests();
                } catch {
                    setAlertConfig({
                        visible: true,
                        title: 'Error',
                        message: 'Failed to delete request',
                        confirmText: 'OK',
                        isDestructive: false,
                        onConfirm: () => setAlertConfig(prev => ({ ...prev, visible: false }))
                    });
                }
            }
        });
    };

    const openChat = async (request: any, userId: string) => {
        try {
            const conversation = request?.conversationId
                ? { _id: request.conversationId }
                : await ensureConversationWithUser(userId, request?.post?._id);
            navigation.navigate('ChatWindow', { conversation });
        } catch (error) {
            console.error(error);
            setAlertConfig({
                visible: true,
                title: 'Error',
                message: 'Failed to start chat',
                confirmText: 'OK',
                isDestructive: false,
                onConfirm: () => setAlertConfig(prev => ({ ...prev, visible: false }))
            });
        }
    };

    const updateRequestInState = (updatedRequest: any) => {
        setReceivedRequests(prev => prev.map(req => req._id === updatedRequest._id ? updatedRequest : req));
        setSentRequests(prev => prev.map(req => req._id === updatedRequest._id ? updatedRequest : req));
    };

    const handleShareLocation = async (id: string) => {
        try {
            const loc = await getCurrentLocation();
            if (!loc) {
                Alert.alert('Location unavailable', 'Unable to get your location. Please enable location services and try again.');
                return;
            }
            const res = await api.post(`/contacts/${id}/location-share`, {
                lat: loc.latitude,
                lng: loc.longitude,
                expiresInMinutes: 120,
            });
            updateRequestInState(res.data);
            Alert.alert('Shared', 'Your location is shared for 2 hours.');
        } catch (e: any) {
            const msg = e?.response?.data?.msg || e?.userFriendlyMessage || e?.message || 'Failed to share location';
            Alert.alert('Error', msg);
        }
    };

    const handleRevokeLocation = async (id: string) => {
        try {
            const res = await api.delete(`/contacts/${id}/location-share`);
            updateRequestInState(res.data);
            Alert.alert('Done', 'Location sharing revoked.');
        } catch (e: any) {
            const msg = e?.response?.data?.msg || e?.userFriendlyMessage || e?.message || 'Failed to revoke';
            Alert.alert('Error', msg);
        }
    };

    const handleComplete = async (id: string) => {
        try {
            const res = await api.put(`/contacts/${id}/status`, { status: 'completed' });
            const nextLists = applyCompletionResult(
                receivedRequests,
                sentRequests,
                res.data
            );
            setReceivedRequests(nextLists.receivedRequests);
            setSentRequests(nextLists.sentRequests);

            if (!res.data?.request) {
                // Older servers only return a summary; refresh to get the retained request.
                fetchRequests();
            }
        } catch (error) {
            console.error(error);
            setAlertConfig({
                visible: true,
                title: 'Error',
                message: 'Failed to mark work complete',
                confirmText: 'OK',
                isDestructive: false,
                onConfirm: () => setAlertConfig(prev => ({ ...prev, visible: false }))
            });
        }
    };

    const handleRate = async (id: string, score: number, review: string) => {
        try {
            const res = await api.post(`/contacts/${id}/rate`, { score, review });
            updateRequestInState(res.data);
            setAlertConfig({
                visible: true,
                title: 'Thanks for rating',
                message: 'Your rating has been submitted.',
                confirmText: 'OK',
                isDestructive: false,
                onConfirm: () => setAlertConfig(prev => ({ ...prev, visible: false }))
            });
        } catch (error: any) {
            setAlertConfig({
                visible: true,
                title: 'Error',
                message: error?.response?.data?.msg || error?.userFriendlyMessage || 'Failed to submit rating',
                confirmText: 'OK',
                isDestructive: false,
                onConfirm: () => setAlertConfig(prev => ({ ...prev, visible: false }))
            });
            throw error;
        }
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const renderReceivedItem = ({ item, index }: any) => {
        if (!item.post) return null;

        return (
            <Animated.View entering={FadeInDown.delay(index * 100).springify()}>
                <View style={styles.requestCard}>
                    <View style={styles.cardHeader}>
                        {item.post.images && item.post.images[0] ? (
                            <Image source={{ uri: item.post.images[0] }} style={styles.postThumbnail} />
                        ) : (
                            <View style={[styles.postThumbnail, styles.placeholderThumbnail]}>
                                <Image source={require('../assets/logo.png')} style={{ width: 24, height: 24, opacity: 0.5 }} />
                            </View>
                        )}
                        <View style={styles.headerText}>
                            <TouchableOpacity
                                onPress={() => navigation.navigate('PostDetails', { id: item.post._id })}
                                accessibilityRole="link"
                                accessibilityLabel={`View post ${item.post.title}`}
                                hitSlop={ACCESSIBILITY_HIT_SLOP}
                            >
                                <Text testID="requests-post-title" style={styles.postTitle} numberOfLines={1}>{item.post.title}</Text>
                            </TouchableOpacity>
                            <View style={styles.metaRow}>
                                <Text style={styles.postType}>{item.post.type}</Text>
                                <Text style={styles.dateText}>• {formatDate(item.createdAt)}</Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            onPress={() => handleDelete(item._id, 'clear')}
                            style={styles.deleteIcon}
                            accessibilityRole="button"
                            accessibilityLabel={`Dismiss request for ${item.post.title}`}
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                        >
                            <Trash2 size={18} color={colors.textMuted} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.requesterSection}>
                        <Image
                            source={{ uri: getAvatarUrl(item.requester) }}
                            style={styles.avatar}
                        />
                        <View style={{ marginLeft: 12, flex: 1 }}>
                            <Text testID="requests-user-name" style={styles.userName}>{item.requester?.displayName}</Text>
                            <Text style={styles.requestContext}>wants to contact you</Text>
                        </View>
                    </View>

                    {item.status === 'pending' ? (
                        <View style={styles.buttonRow}>
                            <TouchableOpacity
                                onPress={() => handleAction(item._id, 'rejected')}
                                style={[styles.actionButton, styles.rejectButton]}
                                accessibilityRole="button"
                                accessibilityLabel={`Reject request from ${item.requester?.displayName || 'user'}`}
                            >
                                <X size={16} color={colors.danger} />
                                <Text style={styles.rejectText}>Reject</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => handleAction(item._id, 'accepted')}
                                style={[styles.actionButton, styles.approveButton]}
                                accessibilityRole="button"
                                accessibilityLabel={`Accept request from ${item.requester?.displayName || 'user'}`}
                            >
                                <Check size={16} color={colors.success} />
                                <Text style={styles.approveText}>Accept</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View>
                            <View style={[
                                styles.statusBadge,
                                item.status === 'accepted' || item.status === 'completed' ? styles.approvedBadge : styles.rejectedBadge,
                                { marginTop: 12 }
                            ]}>
                                <Text style={[
                                    styles.statusText,
                                    item.status === 'accepted' || item.status === 'completed' ? styles.approvedText : styles.rejectedText
                                ]}>Request {item.status}</Text>
                            </View>
                            {item.status === 'accepted' && (
                                <View style={styles.postDecisionActions}>
                                    <TouchableOpacity
                                        onPress={() => handleShareLocation(item._id)}
                                        style={styles.completeButton}
                                        accessibilityRole="button"
                                        accessibilityLabel="Share location for two hours"
                                    >
                                        <MapPin size={16} color={colors.success} />
                                        <Text style={styles.completeButtonText}>SHARE LOCATION (2H)</Text>
                                    </TouchableOpacity>
                                    {item.locationShare?.status === 'granted' && (
                                        <TouchableOpacity
                                            onPress={() => handleRevokeLocation(item._id)}
                                            style={styles.completeButton}
                                            accessibilityRole="button"
                                            accessibilityLabel="Revoke shared location"
                                        >
                                            <Text style={styles.completeButtonText}>REVOKE LOCATION</Text>
                                        </TouchableOpacity>
                                    )}
                                    <TouchableOpacity
                                        onPress={() => openChat(item, item.requester._id)}
                                        style={styles.chatButtonNeon}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Start chat with ${item.requester?.displayName || 'user'}`}
                                    >
                                        <MessageCircle size={18} color={colors.white} />
                                        <Text style={styles.chatButtonText}>START CHAT</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => handleComplete(item._id)}
                                        style={styles.completeButton}
                                        accessibilityRole="button"
                                        accessibilityLabel="Mark request complete"
                                    >
                                        <BadgeCheck size={16} color={colors.success} />
                                        <Text style={styles.completeButtonText}>MARK COMPLETE</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                            {item.status === 'completed' && (
                                <View style={styles.postDecisionActions}>
                                    {item.canRate ? (
                                        <TouchableOpacity
                                            onPress={() => setRatingRequest(item)}
                                            style={styles.rateButton}
                                            accessibilityRole="button"
                                            accessibilityLabel="Rate completed work"
                                        >
                                            <Star size={16} color={colors.warning} />
                                            <Text style={styles.rateButtonText}>RATE WORK</Text>
                                        </TouchableOpacity>
                                    ) : (
                                        <Text style={styles.ratedText}>
                                            {item.myRating ? `You rated ${item.myRating.score}/5` : 'Work completed'}
                                        </Text>
                                    )}
                                </View>
                            )}
                        </View>
                    )}
                </View>
            </Animated.View>
        );
    };

    const renderSentItem = ({ item, index }: any) => {
        if (!item.post) return null;

        return (
            <Animated.View entering={FadeInDown.delay(index * 100).springify()}>
                <View style={styles.requestCard}>
                    <View style={styles.cardHeader}>
                        {item.post.images && item.post.images[0] ? (
                            <Image source={{ uri: item.post.images[0] }} style={styles.postThumbnail} />
                        ) : (
                            <View style={[styles.postThumbnail, styles.placeholderThumbnail]}>
                                <Image source={require('../assets/logo.png')} style={{ width: 24, height: 24, opacity: 0.5 }} />
                            </View>
                        )}
                        <View style={styles.headerText}>
                            <Text style={styles.postTitleLarge} numberOfLines={1}>{item.post?.title}</Text>
                            <View style={styles.metaRow}>
                                <Text style={styles.sentToText}>To: <Text style={{ fontWeight: 'bold', color: colors.text }}>{item.recipient?.displayName}</Text></Text>
                                <Text style={styles.dateText}>• {formatDate(item.createdAt)}</Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            onPress={() => handleDelete(item._id, 'withdraw')}
                            style={styles.deleteIcon}
                            accessibilityRole="button"
                            accessibilityLabel={`Withdraw request for ${item.post?.title || 'post'}`}
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                        >
                            <Trash2 size={18} color={colors.textMuted} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.footerRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Text style={[styles.statusLabel, { marginRight: 8 }]}>Status:</Text>
                            <View style={[
                                styles.statusChip,
                                item.status === 'accepted' || item.status === 'completed' ? styles.approvedBadge :
                                    item.status === 'rejected' ? styles.rejectedBadge : styles.pendingBadge
                            ]}>
                                <Text style={[
                                    styles.statusText,
                                    item.status === 'accepted' || item.status === 'completed' ? styles.approvedText :
                                        item.status === 'rejected' ? styles.rejectedText : styles.pendingText,
                                    { fontSize: 12 }
                                ]}>{item.status}</Text>
                            </View>
                        </View>

                        {item.status === 'accepted' && (
                            <View style={styles.contactActions}>
                                {item.locationShare?.available && item.locationShare?.sharedLocation && (
                                    <TouchableOpacity
                                        onPress={() => {
                                            const { lat, lng } = item.locationShare.sharedLocation;
                                            Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
                                        }}
                                        style={[styles.iconButtonNeon, { marginRight: 8 }]}
                                        accessibilityRole="button"
                                        accessibilityLabel="Open shared location in maps"
                                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                                    >
                                        <Navigation size={18} color={colors.white} />
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity
                                    onPress={() => openChat(item, item.recipient._id)}
                                    style={styles.iconButtonNeon}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Chat with ${item.recipient?.displayName || 'recipient'}`}
                                    hitSlop={ACCESSIBILITY_HIT_SLOP}
                                >
                                    <MessageCircle size={18} color={colors.white} />
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>

                    {item.status === 'completed' && (
                        <View style={styles.postDecisionActions}>
                            {item.canRate ? (
                                <TouchableOpacity
                                    onPress={() => setRatingRequest(item)}
                                    style={styles.rateButton}
                                >
                                    <Star size={16} color={colors.warning} />
                                    <Text style={styles.rateButtonText}>RATE WORK</Text>
                                </TouchableOpacity>
                            ) : (
                                <Text style={styles.ratedText}>
                                    {item.myRating ? `You rated ${item.myRating.score}/5` : 'Work completed'}
                                </Text>
                            )}
                        </View>
                    )}
                </View>
            </Animated.View>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <StatusBar
                barStyle={isDark ? 'light-content' : 'dark-content'}
            />
            <View style={styles.innerContainer}>
                <View style={styles.headerBar}>
                    {canGoBack && (
                        <TouchableOpacity
                            testID="requests-back-button"
                            accessibilityRole="button"
                            accessibilityLabel="Go back"
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                            onPress={handleBack}
                            style={[styles.backButton, { backgroundColor: colors.card, borderColor: colors.border }]}
                        >
                            <ArrowLeft size={20} color={colors.text} />
                        </TouchableOpacity>
                    )}
                    <Text style={[styles.headerTitle, { color: colors.text }]}>
                        Requests<Text style={{ color: colors.primary }}>.</Text>
                    </Text>
                </View>

                <View style={styles.tabsWrapper}>
                    <View style={[styles.tabsContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
                        <TouchableOpacity
                            onPress={() => setActiveTab('received')}
                            accessibilityRole="tab"
                            accessibilityLabel="Received requests"
                            accessibilityState={{ selected: activeTab === 'received' }}
                            style={[
                                styles.tab,
                                activeTab === 'received'
                                    ? { backgroundColor: colors.primary }
                                    : { backgroundColor: 'transparent' }
                            ]}
                        >
                            <Text style={[
                                styles.tabText,
                                activeTab === 'received'
                                    ? { color: colors.white, fontWeight: 'bold' }
                                    : { color: colors.textSecondary }
                            ]}>Received</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => setActiveTab('sent')}
                            accessibilityRole="tab"
                            accessibilityLabel="Sent requests"
                            accessibilityState={{ selected: activeTab === 'sent' }}
                            style={[
                                styles.tab,
                                activeTab === 'sent'
                                    ? { backgroundColor: colors.primary }
                                    : { backgroundColor: 'transparent' }
                            ]}
                        >
                            <Text style={[
                                styles.tabText,
                                activeTab === 'sent'
                                    ? { color: colors.white, fontWeight: 'bold' }
                                    : { color: colors.textSecondary }
                            ]}>Sent</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {loading ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator color={colors.primary} size="large" />
                    </View>
                ) : (
                    <FlatList
                        data={activeTab === 'received' ? receivedRequests : sentRequests}
                        keyExtractor={item => item._id}
                        renderItem={activeTab === 'received' ? renderReceivedItem : renderSentItem}
                        contentContainerStyle={styles.listContent}
                        ListEmptyComponent={
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No requests found</Text>
                            </View>
                        }
                    />
                )}
            </View>

            <RateRequestModal
                visible={Boolean(ratingRequest)}
                request={ratingRequest}
                onClose={() => setRatingRequest(null)}
                onSubmit={handleRate}
            />

            <ThemedAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                confirmText={alertConfig.confirmText}
                isDestructive={alertConfig.isDestructive}
                onCancel={() => setAlertConfig(prev => ({ ...prev, visible: false }))}
                onConfirm={alertConfig.onConfirm}
            />
        </SafeAreaView>
    );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    innerContainer: {
        flex: 1,
        paddingHorizontal: 16,
        paddingTop: 12,
    },
    headerBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 12,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 32,
        fontWeight: '800',
        letterSpacing: -0.5,
    },
    tabsWrapper: {
        marginBottom: 12,
    },
    tabsContainer: {
        flexDirection: 'row',
        padding: 4,
        borderRadius: 12,
        borderWidth: 1,
    },
    tab: {
        flex: 1,
        borderRadius: 8,
        alignItems: 'center',
        paddingVertical: 10,
    },
    tabText: {
        fontSize: 14,
        fontWeight: '600',
    },
    listContent: {
        paddingBottom: 110,
    },
    requestCard: {
        marginBottom: 12,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
    },

    cardHeader: {
        flexDirection: 'row',
        marginBottom: 12,
    },
    postThumbnail: {
        width: 60,
        height: 60,
        borderRadius: 8,
        backgroundColor: colors.elevated,
        marginRight: 12,
    },
    placeholderThumbnail: {
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    headerText: {
        flex: 1,
        justifyContent: 'center',
    },
    deleteIcon: {
        padding: 4,
        marginLeft: 8,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    dateText: {
        fontSize: 12,
        marginLeft: 6,
    },
    requesterSection: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.elevated,
    },

    userName: {
        color: colors.text,
        fontWeight: 'bold',
        fontSize: 16,
    },
    requestContext: {
        color: colors.textSecondary,
        fontSize: 12,
    },
    postTitle: {
        color: colors.info,
        fontWeight: '500',
        fontSize: 14,
    },
    buttonRow: {
        flexDirection: 'row',
        marginTop: 8,
    },
    actionButton: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
    },
    rejectButton: {
        backgroundColor: colors.dangerSoft,
        borderColor: colors.danger,
        marginRight: 8,
    },
    approveButton: {
        backgroundColor: colors.successSoft,
        borderColor: colors.success,
        marginLeft: 8,
    },
    rejectText: {
        color: colors.danger,
        fontWeight: 'bold',
        marginLeft: 8,
    },
    approveText: {
        color: colors.success,
        fontWeight: 'bold',
        marginLeft: 8,
    },
    statusBadge: {
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
        borderWidth: 1,
    },
    approvedBadge: {
        backgroundColor: colors.successSoft,
        borderColor: colors.success,
    },
    rejectedBadge: {
        backgroundColor: colors.dangerSoft,
        borderColor: colors.danger,
    },
    statusText: {
        fontWeight: 'bold',
        textTransform: 'capitalize',
    },
    approvedText: {
        color: colors.success,
    },
    rejectedText: {
        color: colors.danger,
    },
    pendingText: {
        color: colors.warning,
    },
    sentToText: {
        color: colors.textSecondary,
        fontSize: 12,
    },
    postTitleLarge: {
        color: colors.text,
        fontWeight: 'bold',
        fontSize: 20,
        marginTop: 4,
    },
    postType: {
        color: colors.textMuted,
        fontSize: 12,
        textTransform: 'capitalize',
        marginTop: 2,
    },
    divider: {
        height: 1,
        backgroundColor: colors.borderSoft,
        marginVertical: 12,
    },
    footerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    statusLabel: {
        color: colors.textMuted,
        fontSize: 11,
        marginBottom: 2,
    },
    statusTextLarge: {
        fontWeight: 'bold',
        textTransform: 'capitalize',
        fontSize: 16,
    },
    contactActions: {
        flexDirection: 'row',
    },
    postDecisionActions: {
        marginTop: 12,
        gap: 10,
    },
    whatsappButton: {
        backgroundColor: colors.success,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        marginRight: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    callButton: {
        backgroundColor: colors.info,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    actionButtonLabel: {
        color: colors.white,
        fontWeight: 'bold',
        fontSize: 14,
    },
    callButtonText: { // Keeping for fallback if logic changes
        color: colors.white,
    },
    statusChip: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        borderWidth: 1,
    },
    pendingBadge: {
        backgroundColor: colors.warningSoft,
        borderColor: colors.warning,
    },
    iconButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 8,
    },
    loadingContainer: {
        marginTop: 40,
        alignItems: 'center',
    },
    emptyContainer: {
        marginTop: 80,
        alignItems: 'center',
    },
    emptyText: {
        color: colors.textMuted,
        fontSize: 16,
    },
    chatButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 10,
        marginTop: 12,
        gap: 8,
    },
    chatButtonText: {
        color: colors.white,
        fontWeight: 'bold',
    },
    chatButtonNeon: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 12,
        marginTop: 12,
        gap: 8,
        backgroundColor: colors.primary,
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 5,
    },
    iconButtonNeon: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.primary,
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 5,
    },
    completeButton: {
        minHeight: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.success,
        backgroundColor: colors.successSoft,
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'row',
        gap: 8,
    },
    completeButtonText: {
        color: colors.success,
        fontWeight: '800',
        fontSize: 12,
    },
    rateButton: {
        minHeight: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.warning,
        backgroundColor: colors.warningSoft,
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'row',
        gap: 8,
    },
    rateButtonText: {
        color: colors.warning,
        fontWeight: '800',
        fontSize: 12,
    },
    ratedText: {
        color: colors.textMuted,
        fontSize: 12,
        textAlign: 'center',
    },
});

export default RequestsScreen;
