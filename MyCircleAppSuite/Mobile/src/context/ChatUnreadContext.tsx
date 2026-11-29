import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Sound from 'react-native-sound';

import api from '../services/api';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';

interface ChatUnreadContextType {
    unreadCount: number;
    refresh: () => Promise<void>;
}

const ChatUnreadContext = createContext<ChatUnreadContextType | null>(null);

export const useChatUnread = () => {
    const context = useContext(ChatUnreadContext);
    if (!context) throw new Error('useChatUnread must be used within ChatUnreadProvider');
    return context;
};

// Playback in silent mode; one configuration for the whole app.
Sound.setCategory('Playback');

const playMessageSound = () => {
    let sound: Sound | null = null;
    sound = new Sound('notification.mp3', Sound.MAIN_BUNDLE, (error) => {
        if (error || !sound) {
            sound?.release();
            return;
        }

        sound.play((success) => {
            if (!success) console.log('Sound playback failed');
            sound?.release();
        });
    });
};

/**
 * Chat unread state is session-wide. Keeping the count, its socket listeners,
 * and the notification sound here prevents the two FeedScreen tabs and
 * MainTabs from each installing their own copy.
 */
export const ChatUnreadProvider = ({ children }: { children: React.ReactNode }) => {
    const { isAuthenticated } = useAuth();
    const { socket } = useSocket();
    const [unreadCount, setUnreadCount] = useState(0);
    const seqRef = useRef(0);

    const refresh = useCallback(async () => {
        if (!isAuthenticated) {
            setUnreadCount(0);
            return;
        }

        const seq = ++seqRef.current;
        try {
            const res = await api.get('/chat/unread/count');
            if (seq === seqRef.current) {
                setUnreadCount(typeof res.data?.count === 'number' ? res.data.count : 0);
            }
        } catch (err) {
            console.error('Failed to fetch unread messages count', err);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        if (!socket || !isAuthenticated) return;

        const handleReceiveMessage = () => {
            void refresh();
            playMessageSound();
        };
        const handleRead = () => {
            void refresh();
        };

        socket.on('receive_message', handleReceiveMessage);
        socket.on('messages_read', handleRead);
        socket.on('unread_count_update', handleRead);

        return () => {
            socket.off('receive_message', handleReceiveMessage);
            socket.off('messages_read', handleRead);
            socket.off('unread_count_update', handleRead);
        };
    }, [socket, isAuthenticated, refresh]);

    return (
        <ChatUnreadContext.Provider value={{ unreadCount, refresh }}>
            {children}
        </ChatUnreadContext.Provider>
    );
};
