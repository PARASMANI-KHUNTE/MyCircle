import { useAuth } from '../context/AuthContext';
import { isAdminUser } from '../utils/adminAccess';

/**
 * Admin screens run their own hooks before AdminGuard can decide whether to
 * render them, so privileged loads must use this gate instead of assuming the
 * guard already ran.
 */
export const useAdminGate = () => {
    const { user, isLoading } = useAuth() as any;

    return {
        canFetch: !isLoading && isAdminUser(user),
        currentUser: user,
        profileReady: !isLoading && !!user,
    };
};
