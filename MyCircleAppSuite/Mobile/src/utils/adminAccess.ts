export const isAdminUser = (user: { role?: string } | null | undefined): boolean => user?.role === 'admin';
