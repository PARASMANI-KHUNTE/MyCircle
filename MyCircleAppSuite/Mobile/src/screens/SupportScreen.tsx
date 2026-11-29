import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import AppScreen from '../components/layout/AppScreen';
import ScreenHeader from '../components/layout/ScreenHeader';
import { Alert } from '../utils/alert';
import { useTheme } from '../context/ThemeContext';
import { submitSupportRequest } from '../services/supportService';
import { SupportSubjectType, SupportType } from '../utils/supportSubmission';
import { ACCESSIBILITY_HIT_SLOP, accessibilityState } from '../utils/accessibility';

const TYPES: SupportType[] = ['report', 'help', 'feedback'];
const CATEGORIES = ['spam', 'harassment', 'scam', 'impersonation', 'hate_speech', 'nudity', 'violence', 'other'];

const SupportScreen = ({ navigation, route }: any) => {
    const { colors } = useTheme();
    const params = route.params || {};
    const hasReportContext = Boolean(
        params.subjectId ||
        params.reportedUserId ||
        (params.subjectType && params.subjectType !== 'other')
    );
    const initialType: SupportType = hasReportContext ? 'report' : params.type || 'help';
    const [type, setType] = useState<SupportType>(initialType);
    const [message, setMessage] = useState('');
    const [category, setCategory] = useState('other');
    const [sending, setSending] = useState(false);

    useEffect(() => {
        setType(initialType);
    }, [initialType]);

    const submit = async () => {
        if (message.trim().length < 3) {
            Alert.alert('Missing details', 'Please provide a little more detail.');
            return;
        }

        setSending(true);
        try {
            await submitSupportRequest({
                type,
                message,
                category,
                subjectType: (params.subjectType || 'other') as SupportSubjectType,
                subjectId: params.subjectId,
                reportedUserId: params.reportedUserId,
            });
            Alert.alert('Submitted', 'Thanks! Our team will review your submission.', [
                { text: 'OK', onPress: () => navigation.goBack() },
            ]);
        } catch (error: any) {
            Alert.alert('Error', error?.userFriendlyMessage || 'Could not submit your request. Please try again.');
        } finally {
            setSending(false);
        }
    };

    return (
        <AppScreen>
            <KeyboardAvoidingView
                testID="support-keyboard-avoiding-view"
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <ScreenHeader title={type === 'report' ? 'Report' : type === 'feedback' ? 'Feedback' : 'Help'} onBack={() => navigation.goBack()} />
                <ScrollView
                    style={styles.form}
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.typeRow}>
                        {TYPES.map((option) => {
                            const locked = hasReportContext && option !== 'report';
                            return (
                                <TouchableOpacity
                                    key={option}
                                    testID={`support-type-${option}`}
                                    disabled={locked}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${option} request type`}
                                    accessibilityState={accessibilityState(type === option, locked)}
                                    hitSlop={ACCESSIBILITY_HIT_SLOP}
                                    style={[
                                        styles.typeButton,
                                        {
                                            borderColor: colors.borderSoft,
                                            backgroundColor: type === option ? colors.primary : colors.cardSoft,
                                            opacity: locked ? 0.45 : 1,
                                        },
                                    ]}
                                    onPress={() => setType(option)}
                                >
                                    <Text style={{
                                        color: type === option ? colors.white : colors.text,
                                        fontWeight: type === option ? '800' : '600',
                                        textTransform: 'capitalize',
                                    }}>
                                        {option}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {hasReportContext && (
                        <Text testID="support-context-note" style={[styles.contextNote, { color: colors.textSecondary }]}>
                            This report is linked to the item you selected, so its type is locked.
                        </Text>
                    )}

                    <Text style={[styles.label, { color: colors.text }]}>
                        {type === 'report' ? 'What happened?' : type === 'feedback' ? 'Share your feedback' : 'How can we help?'}
                    </Text>
                    <TextInput
                        testID="support-message-input"
                        value={message}
                        onChangeText={setMessage}
                        multiline
                        maxLength={2000}
                        placeholder={type === 'report' ? 'Describe the issue and include any useful details.' : 'Tell us what you need…'}
                        placeholderTextColor={colors.textMuted}
                        style={[styles.input, styles.textArea, { backgroundColor: colors.cardSoft, borderColor: colors.borderSoft, color: colors.text }]}
                    />

                    {type === 'report' && (
                        <>
                            <Text style={[styles.label, { color: colors.text }]}>Category</Text>
                            <View style={styles.categoryRow}>
                                {CATEGORIES.map((option) => (
                                    <TouchableOpacity
                                        key={option}
                                        onPress={() => setCategory(option)}
                                        accessibilityRole="button"
                                        accessibilityLabel={`${option.replace('_', ' ')} category`}
                                        accessibilityState={accessibilityState(category === option)}
                                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                                        style={[
                                            styles.categoryChip,
                                            { borderColor: colors.borderSoft, backgroundColor: category === option ? colors.primary : colors.cardSoft },
                                        ]}
                                    >
                                        <Text style={{
                                            color: category === option ? colors.white : colors.text,
                                            fontSize: 12,
                                            fontWeight: category === option ? '800' : '400',
                                        }}>
                                            {option.replace('_', ' ')}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </>
                    )}
                </ScrollView>

                <View style={[styles.footer, { borderColor: colors.borderSoft }]}>
                    <TouchableOpacity
                        testID="support-submit-button"
                        style={[styles.submitButton, { backgroundColor: colors.primary, opacity: sending ? 0.6 : 1 }]}
                        onPress={submit}
                        disabled={sending}
                        accessibilityRole="button"
                        accessibilityLabel="Submit support request"
                        accessibilityState={accessibilityState(undefined, sending)}
                    >
                        <Text style={{ color: colors.white, fontWeight: '700' }}>{sending ? 'Submitting…' : 'Submit'}</Text>
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </AppScreen>
    );
};

const styles = StyleSheet.create({
    flex: { flex: 1 },
    form: { flex: 1 },
    content: { padding: 16, paddingBottom: 24 },
    typeRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
    typeButton: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 999, borderWidth: 1 },
    contextNote: { fontSize: 13, lineHeight: 18, marginBottom: 20 },
    label: { fontWeight: '700', marginBottom: 8, textTransform: 'capitalize' },
    input: { borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15 },
    textArea: { minHeight: 140, textAlignVertical: 'top' },
    categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
    categoryChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
    footer: { borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 12 },
    submitButton: { borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
});

export default SupportScreen;
