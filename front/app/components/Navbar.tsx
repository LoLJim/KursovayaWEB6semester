'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Navbar as BsNavbar, Button, Container, Nav } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS } from '../lib/format';
import type { Role } from '../lib/types';

const LINKS: Record<Role, { href: string; label: string }[]> = {
  driver: [
    { href: '/driver', label: '🗺️ Парковка' },
    { href: '/driver/history', label: '🎫 Мои бронирования' },
  ],
  guard: [{ href: '/guard', label: '🛡️ Нарушения' }],
  admin: [
    { href: '/admin', label: '⚙️ Места и брони' },
    { href: '/guard', label: '🛡️ Нарушения' },
    { href: '/owner', label: '📊 Статистика' },
  ],
  owner: [
    { href: '/owner', label: '📊 Статистика' },
    { href: '/admin', label: '⚙️ Места и брони' },
    { href: '/guard', label: '🛡️ Нарушения' },
  ],
  city: [{ href: '/city', label: '🏛️ Статистика города' }],
  system_admin: [
    { href: '/system', label: '🧩 Пользователи и парковки' },
    { href: '/owner', label: '📊 Статистика' },
  ],
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const onLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <BsNavbar bg="white" expand="lg" className="shadow-sm sticky-top" collapseOnSelect>
      <Container>
        <BsNavbar.Brand as={Link} href="/" className="fw-bold text-success">
          🚗 Smart Parking
        </BsNavbar.Brand>

        {user && (
          <>
            <BsNavbar.Toggle aria-controls="main-nav" />
            <BsNavbar.Collapse id="main-nav">
              <Nav className="me-auto">
                {LINKS[user.role].map((link) => (
                  <Nav.Link key={link.href} as={Link} href={link.href} active={pathname === link.href}>
                    {link.label}
                  </Nav.Link>
                ))}
              </Nav>
              <Nav className="align-items-lg-center gap-2">
                <Nav.Link as={Link} href="/profile" active={pathname === '/profile'}>
                  👤 {user.first_name}{' '}
                  <small className="text-muted">({ROLE_LABELS[user.role]})</small>
                </Nav.Link>
                <Button variant="outline-danger" size="sm" onClick={onLogout}>
                  Выйти
                </Button>
              </Nav>
            </BsNavbar.Collapse>
          </>
        )}
      </Container>
    </BsNavbar>
  );
}
