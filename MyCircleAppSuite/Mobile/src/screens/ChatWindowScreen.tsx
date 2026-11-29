// Core chat window component for individual conversations
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, KeyboardAvoidingView, Platform, Image, ActivityIndicator, StyleSheet, StatusBar } from 'react-native';
import { Alert } from '../utils/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { ensureConversationWithUser, getConversationById } from '../services/chat';
import { Send, ArrowLeft, Shield, Check, CheckCheck, Sparkles, MoreVertical } from 'lucide-react-native';
import { getSmartSuggestions } from '../utils/smartSuggestions';
import { getAvatarUrl } from '../utils/avatar';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { getPageMeta } from '../utils/pagination';
import { formatErrorMessage } from '../utils/errorMessage';
import PaginationFooter from '../components/ui/PaginationFooter';
import {
    formatPresenceStatus,
    getParticipantId,
    resolveOtherParticipant,
    resolvePresenceOverride,
    type PresenceOverrides,
} from '../utils/chatPresence';
import { ACCESSIBILITY_HIT_SLOP, accessibilityState } from '../utils/accessibility';

const MESSAGE_PAGE_SIZE = 50;

const ChatWindowScreen = ({ route, navigation }: any) => {
    const { conversation: initialConversation, id: conversationId, recipient } = route.params || {};
    const { socket } = useSocket();
    const { user } = useAuth();
    const [conversation, setConversation] = useState<any>(initialConversation || null);
    const [messages, setMessages] = useState<any[]>([]);
    const [newMessage, setNewMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [pageError, setPageError] = useState<string | null>(null);
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [isTyping, setIsTyping] = useState(false);
    const [presenceOverrides, setPresenceOverrides] = useState<PresenceOverrides>({});
    const flatListRef = useRef<FlatList>(null);
    const typingTimeoutRef = useRef<any>(null);
    const typingContextRef = useRef<{ conversationId?: string; userId?: any; recipientId?: any }>({});
    const initializationRef = useRef<string | null>(null);
    const messagesPageRef = useRef(0);
    const messagesInFlightRef = useRef(false);
    const messagesSeqRef = useRef(0);
    const stickToBottomRef = useRef(true);
    const currentUserId = user?._id || user?.id;

    const resolveConversation = useCallback(async () => {
        if (initialConversation?._id && initialConversation?.participants) {
            setConversation(initialConversation);
            return initialConversation;
        }

        if (initialConversation?._id) {
            const existingConversation = await getConversationById(initialConversation._id);
            if (existingConversation) {
                setConversation(existingConversation);
                return existingConversation;
            }
        }

        if (conversationId) {
            const existingConversation = await getConversationById(conversationId);
            if (existingConversation) {
                setConversation(existingConversation);
                return existingConversation;
            }
        }

        if (recipient?._id && recipient?.postId) {
            const ensuredConversation = await ensureConversationWithUser(recipient._id, recipient.postId);
            setConversation(ensuredConversation);
            return ensuredConversation;
        }

        return null;
    }, [conversationId, initialConversation, recipient]);
    const otherParticipant = resolveOtherParticipant(
        conversation?.participants,
        currentUserId,
        recipient
    );
    const otherParticipantId = getParticipantId(otherParticipant);
    const isRecipientOnline = resolvePresenceOverride(otherParticipant, presenceOverrides);
    const initializationKey = initialConversation?._id
        ? `conversation:${initialConversation._id}`
        : conversationId
            ? `conversation:${conversationId}`
            : recipient?._id
                ? `recipient:${recipient._id}:${recipient.postId || ''}`
                : 'none';

    const fetchMessages = useCallback(async (
        targetConversationId = conversation?._id,
        page = 1
    ) => {
        if (!targetConversationId || messagesInFlightRef.current) return;

        const appendOlder = page > 1;
        const seq = ++messagesSeqRef.current;
        messagesInFlightRef.current = true;
        if (appendOlder) {
            stickToBottomRef.current = false;
            setLoadingMore(true);
        } else {
            setLoading(true);
        }
        setPageError(null);

        try {
            const res = await api.get(`/chat/messages/${targetConversationId}`, {
                params: { page, limit: MESSAGE_PAGE_SIZE },
            });
            const incoming: any[] = Array.isArray(res.data) ? res.data : [];
            const meta = getPageMeta(res.headers, incoming.length, MESSAGE_PAGE_SIZE);
            if (seq !== messagesSeqRef.current) return;

            messagesPageRef.current = page;
            setHasMore(meta.hasMore);
            setMessages((previous) => {
                if (!appendOlder) return incoming;
                const existing = new Set(previous.map((message) => String(message._id)));
                return [
                    ...incoming.filter((message) => !existing.has(String(message._id))),
                    ...previous,
                ];
            });
            if (!appendOlder) stickToBottomRef.current = true;
        } catch (err) {
            if (seq === messagesSeqRef.current) {
                setPageError(formatErrorMessage(err, 'Failed to load messages. Please try again.'));
            }
        } finally {
            if (seq === messagesSeqRef.current) {
                setLoading(false);
                setLoadingMore(false);
                messagesInFlightRef.current = false;
            }
        }
    }, [conversation?._id]);

    const loadOlderMessages = useCallback(() => {
        if (!hasMore || loading || loadingMore || pageError) return;
        return fetchMessages(conversation?._id, messagesPageRef.current + 1);
    }, [conversation?._id, fetchMessages, hasMore, loading, loadingMore, pageError]);

    const markAsRead = useCallback(async (targetConversationId = conversation?._id) => {
        if (!targetConversationId) return;
        try {
            await api.put(`/chat/read/${targetConversationId}`);
        } catch {
            console.error('Failed to mark as read');
        }
    }, [conversation?._id]);

    const generateSuggestions = useCallback((lastMsg = '') => {
        const newSuggestions = getSmartSuggestions(lastMsg);
        setSuggestions(newSuggestions.slice(0, 3));
    }, []);

    const stopTyping = useCallback(() => {
        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
            typingTimeoutRef.current = null;
        }

        const payload = typingContextRef.current;
        if (!socket || !payload.conversationId) return;
        socket.emit('typing_stop', payload);
    }, [socket]);

    useEffect(() => {
        typingContextRef.current = {
            conversationId: conversation?._id || conversationId || undefined,
            userId: currentUserId,
            recipientId: otherParticipantId,
        };
    }, [conversation?._id, conversationId, currentUserId, otherParticipantId]);

    useEffect(() => () => stopTyping(), [stopTyping]);

    useEffect(() => {
        // Conversation state updates change callback identities. Keying the
        // initializer prevents a second fetch/read cycle for the same route.
        if (initializationRef.current === initializationKey) return;
        initializationRef.current = initializationKey;

        const initialize = async () => {
            // A different conversation must not inherit the previous page state.
            messagesSeqRef.current += 1;
            messagesInFlightRef.current = false;
            messagesPageRef.current = 0;
            stickToBottomRef.current = true;
            setMessages([]);
            setHasMore(false);
            setPageError(null);

            const resolvedConversation = await resolveConversation();
            if (!resolvedConversation?._id) {
                setLoading(false);
                return;
            }

            await fetchMessages(resolvedConversation._id);
            await markAsRead(resolvedConversation._id);
            generateSuggestions(resolvedConversation.lastMessage?.text || '');
        };

        void initialize();
    }, [initializationKey, resolveConversation, fetchMessages, markAsRead, generateSuggestions]);

    useEffect(() => {
        if (!conversation?._id || !socket) return;

        const handleReceiveMessage = (data: any) => {
            if (data.conversationId === conversation._id) {
                setMessages(prev => {
                    if (prev.find(m => m._id === data.message._id)) return prev;
                    return [...prev, data.message];
                });
                if ((data.message.sender?._id || data.message.sender) !== currentUserId) {
                    generateSuggestions(data.message.text);
                    markAsRead();
                }
            }
        };

        const handleReadReceipt = (data: any) => {
            if (data.conversationId === conversation._id && data.readerId !== currentUserId) {
                setMessages(prev => prev.map(msg =>
                    msg.sender === currentUserId ? { ...msg, status: 'read' } : msg
                ));
            }
        };

        const handleTypingStart = (data: any) => {
            if (data.conversationId === conversation._id && data.userId !== currentUserId) {
                setIsTyping(true);
            }
        };

        const handleTypingStop = (data: any) => {
            if (data.conversationId === conversation._id) {
                setIsTyping(false);
            }
        };

        const handleConversationDeleted = (data: any) => {
            if (data.conversationId === conversation._id) {
                Alert.alert('Chat Closed', 'This conversation has been closed because the post is no longer available.', [
                    { text: 'OK', onPress: () => navigation.goBack() }
                ]);
            }
        };

        socket.on('receive_message', handleReceiveMessage);
        socket.on('messages_read', handleReadReceipt);
        socket.on('user_typing', handleTypingStart);
        socket.on('user_stop_typing', handleTypingStop);
        socket.on('conversation_deleted', handleConversationDeleted);

        return () => {
            socket.off('receive_message', handleReceiveMessage);
            socket.off('messages_read', handleReadReceipt);
            socket.off('user_typing', handleTypingStart);
            socket.off('user_stop_typing', handleTypingStop);
            socket.off('conversation_deleted', handleConversationDeleted);
        };
    }, [socket, conversation?._id, navigation, currentUserId, generateSuggestions, markAsRead]);

    useEffect(() => {
        if (!socket) return;

        const handleUserOnline = (userId: any) => {
            if (userId) setPresenceOverrides(prev => ({ ...prev, [String(userId)]: true }));
        };

        const handleUserOffline = (userId: any) => {
            if (userId) setPresenceOverrides(prev => ({ ...prev, [String(userId)]: false }));
        };

        socket.on('user_online', handleUserOnline);
        socket.on('user_offline', handleUserOffline);

        return () => {
            socket.off('user_online', handleUserOnline);
            socket.off('user_offline', handleUserOffline);
        };
    }, [socket]);

    const handleInputChange = (text: string) => {
        setNewMessage(text);
        if (!socket || !conversation?._id) return;

        const payload = {
            conversationId: conversation._id,
            userId: currentUserId,
            recipientId: otherParticipantId,
        };
        typingContextRef.current = payload;

        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        else socket.emit('typing_start', payload);

        typingTimeoutRef.current = setTimeout(() => {
            socket.emit('typing_stop', payload);
            typingTimeoutRef.current = null;
        }, 1500);
    };

    const handleSend = async () => {
        if (!newMessage.trim() || !otherParticipantId) return;

        stopTyping();
        const msgText = newMessage.trim();
        setNewMessage('');
        setSuggestions([]);

        const optimisticMsg = {
            _id: Date.now().toString(),
            sender: currentUserId,
            text: msgText,
            status: 'sent',
            createdAt: new Date().toISOString()
        };

        stickToBottomRef.current = true;
        setMessages(prev => [...prev, optimisticMsg]);

        try {
            const activeConversation = conversation?._id ? conversation : await resolveConversation();
            if (!activeConversation?._id) {
                throw new Error('Conversation unavailable');
            }

            if (!conversation?._id) {
                setConversation(activeConversation);
            }

            const response = await api.post('/chat/message', {
                recipientId: otherParticipantId,
                text: msgText,
                postId: activeConversation.postId
            });

            setMessages(prev => prev.map(m => m._id === optimisticMsg._id ? response.data : m));
        } catch (err: any) {
            setMessages(prev => prev.filter(m => m._id !== optimisticMsg._id));
            Alert.alert('Error', err.response?.data?.msg || 'Failed to send message');
        }
    };

    const handleBlock = () => {
        if (!otherParticipantId) {
            return Alert.alert('Unavailable', 'Recipient information is still loading.');
        }
        Alert.alert(
            'Block User',
            `Are you sure you want to block ${otherParticipant?.displayName || 'this user'}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Block',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await api.post(`/user/block/${otherParticipantId}`);
                            navigation.goBack();
                        } catch {
                            Alert.alert('Error', 'Failed to block user');
                        }
                    }
                }
            ]
        );
    };

    const handleReport = () => {
        if (!otherParticipantId) {
            return Alert.alert('Unavailable', 'Recipient information is still loading.');
        }
        Alert.alert(
            'Report User',
            'Would you like to report this user for inappropriate behavior?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Report',
                    onPress: () => navigation.navigate('Support', {
                        type: 'report',
                        subjectType: 'chat',
                        subjectId: conversation?._id,
                        reportedUserId: otherParticipantId,
                    })
                }
            ]
        );
    };

    const renderMessage = ({ item, index }: any) => {
        const senderId = item.sender?._id || item.sender;
        const isOwn = senderId === currentUserId;
        return (
            <Animated.View entering={FadeInDown.delay(index % 10 * 50).springify()}>
                <View style={{
                    alignSelf: isOwn ? 'flex-end' : 'flex-start',
                    marginVertical: 4,
                    maxWidth: '85%',
                }}>
                    <View
                        style={[
                            styles.messageBubble,
                            isOwn ? styles.ownMessageBubble : styles.receivedMessageBubble,
                            {
                                borderBottomRightRadius: isOwn ? 4 : 20,
                                borderBottomLeftRadius: isOwn ? 20 : 4,
                            }
                        ]}
                    >
                        <Text style={styles.messageText}>{item.text}</Text>
                        <View style={styles.messageFooter}>
                            <Text style={styles.messageTime}>
                                {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </Text>
                            {isOwn && (
                                item.status === 'read' ? <CheckCheck size={12} color="#af25f4" /> :
                                    item.status === 'delivered' ? <CheckCheck size={12} color="#94a3b8" /> :
                                        <Check size={12} color="#64748b" />
                            )}
                        </View>
                    </View>
                </View>
            </Animated.View>
        );
    };

    if (!conversation && loading) {
        return (
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="light-content" />
                <View pointerEvents="none" style={styles.backgroundGradient}>
                    <View style={[styles.gradientLayer, { backgroundColor: '#0a0a0a' }]} />
                    <View style={[styles.gradientLayer, { backgroundColor: '#1a1a2e', opacity: 0.8 }]} />
                    <View style={[styles.gradientLayer, { backgroundColor: '#16213e', opacity: 0.6 }]} />
                </View>
                <View style={styles.errorContainer}>
                    <ActivityIndicator size="large" color="#af25f4" />
                </View>
            </SafeAreaView>
        );
    }

    if (!conversation) {
        return (
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="light-content" />
                <View pointerEvents="none" style={styles.backgroundGradient}>
                    <View style={[styles.gradientLayer, { backgroundColor: '#0a0a0a' }]} />
                    <View style={[styles.gradientLayer, { backgroundColor: '#1a1a2e', opacity: 0.8 }]} />
                    <View style={[styles.gradientLayer, { backgroundColor: '#16213e', opacity: 0.6 }]} />
                </View>
                <View style={styles.errorContainer}>
                    <Text style={styles.errorText}>Unable to load conversation</Text>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                        style={styles.backButton}
                    >
                        <ArrowLeft size={24} color="#ffffff" />
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" />
            
            {/* Modern Gradient Background */}
            <View pointerEvents="none" style={styles.backgroundGradient}>
                <View style={[styles.gradientLayer, { backgroundColor: '#0a0a0a' }]} />
                <View style={[styles.gradientLayer, { backgroundColor: '#1a1a2e', opacity: 0.8 }]} />
                <View style={[styles.gradientLayer, { backgroundColor: '#16213e', opacity: 0.6 }]} />
            </View>

            {/* Header */}
            <View style={styles.header}>
                <View style={styles.headerContent}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                        style={styles.backButton}
                    >
                        <ArrowLeft size={24} color="#ffffff" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => otherParticipantId && navigation.navigate('UserProfile', { userId: otherParticipantId })}
                        accessibilityRole="button"
                        accessibilityLabel={`View profile of ${otherParticipant?.displayName || 'chat participant'}`}
                        style={styles.userInfo}
                    >
                        <View style={styles.avatarContainer}>
                            <Image
                                source={{ uri: getAvatarUrl(otherParticipant) }}
                                style={styles.avatar}
                            />
                            {isRecipientOnline && <View style={styles.onlineStatus} />}
                        </View>
                        <View style={styles.userNameContainer}>
                            <Text style={styles.headerUserName}>{otherParticipant?.displayName || 'Chat'}</Text>
                            <Text style={styles.statusText}>{formatPresenceStatus(isRecipientOnline)}</Text>
                        </View>
                    </TouchableOpacity>

                    <View style={styles.headerActions}>
                        <TouchableOpacity
                            onPress={handleBlock}
                            accessibilityRole="button"
                            accessibilityLabel="Block user"
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                            style={styles.actionBtn}
                        >
                            <Shield size={20} color="#94a3b8" />
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={handleReport}
                            accessibilityRole="button"
                            accessibilityLabel="Report user"
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                            style={styles.actionBtn}
                        >
                            <MoreVertical size={20} color="#94a3b8" />
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            <KeyboardAvoidingView
                testID="chat-keyboard-avoiding-view"
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1 }}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
            >
                {loading && messages.length === 0 ? (
                    <View style={styles.errorContainer}>
                        <ActivityIndicator size="large" color="#af25f4" />
                    </View>
                ) : pageError && messages.length === 0 ? (
                    <View style={styles.errorContainer}>
                        <Text style={styles.errorText}>{pageError}</Text>
                        <TouchableOpacity
                            onPress={() => void fetchMessages(conversation._id)}
                            accessibilityRole="button"
                            accessibilityLabel="Retry loading messages"
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                            style={styles.retryButton}
                        >
                            <Text style={styles.retryButtonText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <FlatList
                        ref={flatListRef}
                        data={messages}
                        renderItem={renderMessage}
                        keyExtractor={item => item._id}
                        contentContainerStyle={styles.listContent}
                        onContentSizeChange={() => {
                            if (stickToBottomRef.current) {
                                flatListRef.current?.scrollToEnd({ animated: false });
                            }
                        }}
                        onScroll={(event) => {
                            const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
                            stickToBottomRef.current =
                                contentSize.height - contentOffset.y - layoutMeasurement.height < 100;
                        }}
                        onEndReached={() => void loadOlderMessages()}
                        onEndReachedThreshold={0.5}
                        ListFooterComponent={
                            <PaginationFooter
                                loading={loadingMore}
                                error={messages.length > 0 ? pageError : null}
                                hasMore={hasMore}
                                showEnd={messages.length > 0}
                                onRetry={() => void loadOlderMessages()}
                                endText="Beginning of conversation"
                            />
                        }
                        initialNumToRender={20}
                        showsVerticalScrollIndicator={false}
                    />
                )}

                {isTyping && (
                    <Animated.Text
                        entering={FadeInDown}
                        style={styles.typingIndicator}
                    >
                        {otherParticipant?.displayName} is typing...
                    </Animated.Text>
                )}

                {/* Floating Input Bar */}
                <View style={styles.inputWrapper}>
                    {suggestions.length > 0 && (
                        <View className="mb-3 px-2 flex-row items-center">
                            <Sparkles size={14} color="#af25f4" className="mr-2" />
                            <FlatList
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                data={suggestions}
                                renderItem={({ item }) => (
                                    <TouchableOpacity
                                        onPress={() => {
                                            setNewMessage(item);
                                            setSuggestions([]);
                                        }}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Use suggested message: ${item}`}
                                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                                        className="bg-primary/10 px-4 py-2 rounded-full border border-primary/20 mr-2"
                                    >
                                        <Text className="text-primary text-xs font-bold">{item}</Text>
                                    </TouchableOpacity>
                                )}
                            />
                        </View>
                    )}

                    <View style={styles.inputContainer}>
                        <View style={styles.inputInner}>
                            <TextInput
                                testID="chat-message-input"
                                style={styles.textInput}
                                placeholder="Type a message..."
                                placeholderTextColor="#64748b"
                                value={newMessage}
                                onChangeText={handleInputChange}
                                multiline
                            />
                            <TouchableOpacity
                                testID="chat-send-button"
                                onPress={handleSend}
                                disabled={!newMessage.trim()}
                                accessibilityRole="button"
                                accessibilityLabel="Send message"
                                accessibilityState={accessibilityState(undefined, !newMessage.trim())}
                                hitSlop={ACCESSIBILITY_HIT_SLOP}
                                style={[styles.sendButton, !newMessage.trim() && { opacity: 0.5 }]}
                            >
                                <View style={styles.sendIconWrapper}>
                                    <Send size={20} color="#ffffff" />
                                </View>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    errorText: {
        color: '#94a3b8',
        fontSize: 18,
        marginBottom: 24,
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
        paddingTop: Platform.OS === 'android' ? 10 : 0,
        borderBottomWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        backgroundColor: 'rgba(10, 10, 10, 0.8)',
        zIndex: 10,
    },
    headerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.1)',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    userInfo: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatarContainer: {
        position: 'relative',
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        borderWidth: 1.5,
        borderColor: 'rgba(175, 37, 244, 0.4)',
    },
    onlineStatus: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: '#10b981',
        borderWidth: 2,
        borderColor: '#0a0a0a',
    },
    userNameContainer: {
        marginLeft: 12,
    },
    headerUserName: {
        color: '#ffffff',
        fontSize: 17,
        fontWeight: '700',
    },
    statusText: {
        color: '#10b981',
        fontSize: 12,
        fontWeight: '500',
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    actionBtn: {
        padding: 8,
    },
    listContent: {
        padding: 20,
        paddingBottom: 100,
    },
    messageBubble: {
        padding: 14,
        borderRadius: 20,
        borderWidth: 1,
    },
    ownMessageBubble: {
        backgroundColor: 'rgba(175, 37, 244, 0.2)',
        borderColor: 'rgba(175, 37, 244, 0.3)',
    },
    receivedMessageBubble: {
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderColor: 'rgba(255,255,255,0.1)',
    },
    messageText: {
        color: '#ffffff',
        fontSize: 16,
        lineHeight: 22,
    },
    messageFooter: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        marginTop: 6,
    },
    messageTime: {
        fontSize: 10,
        color: '#64748b',
        marginRight: 6,
    },
    typingIndicator: {
        paddingHorizontal: 24,
        paddingBottom: 12,
        color: '#af25f4',
        fontSize: 12,
        fontStyle: 'italic',
    },
    inputWrapper: {
        padding: 16,
        paddingBottom: Platform.OS === 'ios' ? 0 : 20,
    },
    inputContainer: {
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderRadius: 32,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
    },
    inputInner: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 4,
        paddingLeft: 16,
    },
    textInput: {
        flex: 1,
        fontSize: 16,
        color: '#ffffff',
        maxHeight: 100,
        paddingVertical: 12,
    },
    sendButton: {
        padding: 4,
    },
    sendIconWrapper: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#af25f4',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#af25f4',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
});

export default ChatWindowScreen;
