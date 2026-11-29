import React from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useTheme } from '../../context/ThemeContext';
import { ACCESSIBILITY_HIT_SLOP, accessibilityState } from '../../utils/accessibility';

interface ThemedAlertProps {
    visible: boolean;
    title: string;
    message: string;
    onCancel: () => void;
    onConfirm: () => void;
    confirmText?: string;
    cancelText?: string;
    isDestructive?: boolean;
    confirmDisabled?: boolean;
    confirmLoading?: boolean;
    hideCancel?: boolean;
}

const ThemedAlert = ({
    visible,
    title,
    message,
    onCancel,
    onConfirm,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    isDestructive = false,
    confirmDisabled = false,
    confirmLoading = false,
    hideCancel = false,
}: ThemedAlertProps) => {
    const confirmUnavailable = confirmDisabled || confirmLoading;
    const { colors, shadow } = useTheme();

    return (
        <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
            <Pressable style={[styles.overlay, { backgroundColor: colors.overlay }]} onPress={onCancel}>
                <Pressable
                    style={[styles.alertContainer, shadow.md, { backgroundColor: colors.card, borderColor: colors.borderSoft }]}
                    onPress={(event) => event.stopPropagation()}
                    accessibilityViewIsModal={true}
                >
                    <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">{title}</Text>
                    <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>

                    <View style={[styles.buttonContainer, hideCancel && styles.buttonContainerSingle]}>
                        {!hideCancel && (
                            <TouchableOpacity
                                onPress={onCancel}
                                disabled={confirmLoading}
                                accessibilityRole="button"
                                accessibilityLabel={cancelText}
                                accessibilityState={accessibilityState(undefined, confirmLoading)}
                                hitSlop={ACCESSIBILITY_HIT_SLOP}
                                style={[styles.cancelButton, confirmLoading && styles.disabledButton]}
                                testID="themed-alert-cancel"
                            >
                                <Text style={[styles.cancelText, { color: colors.text }]}>{cancelText}</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            onPress={onConfirm}
                            disabled={confirmUnavailable}
                            accessibilityRole="button"
                            accessibilityLabel={confirmLoading ? 'Working' : confirmText}
                            accessibilityState={accessibilityState(undefined, confirmUnavailable)}
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                            style={[
                                styles.confirmButton,
                                { backgroundColor: isDestructive ? colors.danger : colors.primary },
                                confirmUnavailable && styles.disabledButton,
                            ]}
                            testID="themed-alert-confirm"
                        >
                            <Text style={[styles.confirmText, { color: colors.white }]}>
                                {confirmLoading ? 'Working…' : confirmText}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </Pressable>
            </Pressable>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    alertContainer: {
        width: '100%',
        maxWidth: 340,
        padding: 24,
        borderRadius: 24,
        borderWidth: 1,
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        marginBottom: 12,
    },
    message: {
        fontSize: 16,
        lineHeight: 22,
        marginBottom: 32,
    },
    buttonContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    buttonContainerSingle: {
        justifyContent: 'flex-end',
    },
    cancelButton: {
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    confirmButton: {
        paddingHorizontal: 28,
        paddingVertical: 12,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 120,
    },
    confirmText: {
        fontWeight: '700',
        fontSize: 16,
    },
    cancelText: {
        fontWeight: '600',
        fontSize: 16,
    },
    disabledButton: {
        opacity: 0.6,
    },
});

export default ThemedAlert;
