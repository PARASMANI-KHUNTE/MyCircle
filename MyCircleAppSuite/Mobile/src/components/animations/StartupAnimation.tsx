import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withSpring,
    withDelay,
    withTiming,
    withRepeat,
} from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';

const StartupAnimation = ({ onComplete }: { onComplete: () => void }) => {
    const { colors } = useTheme();
    const scale = useSharedValue(0);
    const opacity = useSharedValue(0);
    const textY = useSharedValue(20);
    const hiveRotate = useSharedValue(0);
    const onCompleteRef = useRef(onComplete);
    onCompleteRef.current = onComplete;
    const animationValuesRef = useRef({ scale, opacity, textY, hiveRotate });
    animationValuesRef.current = { scale, opacity, textY, hiveRotate };

    useEffect(() => {
        animationValuesRef.current.scale.value = withSpring(1, { damping: 12 });
        animationValuesRef.current.opacity.value = withTiming(1, { duration: 800 });
        animationValuesRef.current.hiveRotate.value = withDelay(
            500,
            withRepeat(withTiming(10, { duration: 100 }), 6, true)
        );
        animationValuesRef.current.textY.value = withDelay(300, withSpring(0));

        let exitTimer: ReturnType<typeof setTimeout> | undefined;
        const entranceTimer = setTimeout(() => {
            animationValuesRef.current.scale.value = withTiming(0, { duration: 500 });
            animationValuesRef.current.opacity.value = withTiming(0, { duration: 500 });
            exitTimer = setTimeout(() => onCompleteRef.current?.(), 600);
        }, 2500);

        return () => {
            clearTimeout(entranceTimer);
            if (exitTimer) {
                clearTimeout(exitTimer);
            }
        };
    }, []);

    const logoStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }, { rotate: hiveRotate.value + 'deg' }],
        opacity: opacity.value,
    }));

    const textStyle = useAnimatedStyle(() => ({
        opacity: opacity.value,
        transform: [{ translateY: textY.value }],
    }));

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <Animated.View style={[styles.logoContainer, logoStyle]}>
                {/* Official MyCircle Logo */}
                <View style={[styles.logoCircle, { backgroundColor: colors.cardSoft, borderColor: colors.borderSoft }]}>
                    <Image
                        source={require('../../assets/logo.png')}
                        style={styles.logoImage}
                        resizeMode="contain"
                    />
                </View>
            </Animated.View>

            <Animated.View style={[styles.textContainer, textStyle]}>
                <Text style={[styles.title, { color: colors.text }]}>
                    My<Text style={{ color: colors.accent }}>Circle</Text>
                </Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                    Your Neighborhood Hub
                </Text>
            </Animated.View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    logoContainer: {
        width: 120,
        height: 120,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    logoCircle: {
        width: 88,
        height: 88,
        borderRadius: 28,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
    },
    logoImage: {
        width: 58,
        height: 58,
    },
    textContainer: {
        alignItems: 'center',
    },
    title: {
        fontSize: 36,
        fontWeight: '900',
        letterSpacing: -1,
    },
    subtitle: {
        fontSize: 14,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 2,
        marginTop: 4,
    },
});

export default StartupAnimation;
