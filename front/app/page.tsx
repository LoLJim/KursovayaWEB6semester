'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import Loading from './components/Loading';
import { useAuth } from './context/AuthContext';
import { ROLE_HOME } from './lib/format';

// Перенаправление на стартовую страницу роли
export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? ROLE_HOME[user.role] : '/login');
  }, [user, loading, router]);

  return <Loading />;
}
