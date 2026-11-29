import React, { useState } from 'react';

import ThemedAlert from '../components/ui/ThemedAlert';
import { Alert } from '../utils/alert';
import { formatErrorMessage } from '../utils/errorMessage';

type ConfirmRequest = {
    title: string;
    message: string;
    confirmText?: string;
    isDestructive?: boolean;
    onConfirm: () => void | Promise<void>;
};

export const useConfirmDialog = () => {
    const [request, setRequest] = useState<ConfirmRequest | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const confirm = (next: ConfirmRequest) => setRequest(next);

    const handleConfirm = async () => {
        if (!request || submitting) return;

        setSubmitting(true);
        try {
            await request.onConfirm();
        } catch (error) {
            Alert.alert('Error', formatErrorMessage(error, 'Please try again.'));
        } finally {
            setSubmitting(false);
            setRequest(null);
        }
    };

    const dialog = (
        <ThemedAlert
            visible={!!request}
            title={request?.title || ''}
            message={request?.message || ''}
            confirmText={request?.confirmText || 'Confirm'}
            isDestructive={request?.isDestructive}
            confirmLoading={submitting}
            onCancel={() => setRequest(null)}
            onConfirm={() => { void handleConfirm(); }}
        />
    );

    return { confirm, dialog, submitting };
};
