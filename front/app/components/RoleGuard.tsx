'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { ROLE_HOME } from '../lib/format';
import type { Role } from '../lib/types';
import Loading from './Loading';

// Пускает на страницу только пользователей с указанными ролями.
// Окончательная проверка прав всё равно выполняется на backend.
export default function RoleGuard({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const allowed = !!user && roles.includes(user.role);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else if (!roles.includes(user.role)) router.replace(ROLE_HOME[user.role]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, router, roles.join(',')]);

  if (!allowed) return <Loading />;
  return <>{children}</>;
}
