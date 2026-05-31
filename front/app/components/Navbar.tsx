'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Navbar as BsNavbar, Nav, Container, Button } from 'react-bootstrap';

export default function Navbar() {
  const [role, setRole] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    setRole(localStorage.getItem('role'));
  }, []);

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    router.push('/login');
  };

  if (!role) return null;

  const getLinks = () => {
    const links: Record<string, { href: string; label: string; icon: string }[]> = {
      driver: [{ href: '/driver', label: 'Карта парковки', icon: '🗺️' }],
      guard: [{ href: '/guard', label: 'Нарушения', icon: '🛡️' }],
      admin: [{ href: '/admin', label: 'Управление', icon: '⚙️' }],
      owner: [{ href: '/owner', label: 'Дашборд', icon: '📊' }],
      city: [{ href: '/city', label: 'Статистика', icon: '🏛️' }],
    };
    return links[role] || [];
  };

  const getRoleName = () => {
    const names: Record<string, string> = {
      driver: 'Водитель',
      guard: 'Охранник',
      admin: 'Администратор',
      owner: 'Владелец',
      city: 'Городские власти',
    };
    return names[role] || role;
  };

  return (
    <BsNavbar bg="white" expand="lg" className="shadow-sm sticky-top">
      <Container>
        <BsNavbar.Brand as={Link} href="/" className="fw-bold text-success">
          🚗 Smart Parking
        </BsNavbar.Brand>
        <BsNavbar.Toggle aria-controls="basic-navbar-nav" />
        <BsNavbar.Collapse id="basic-navbar-nav">
          <Nav className="me-auto">
            {getLinks().map(link => (
              <Nav.Link key={link.href} as={Link} href={link.href}>
                {link.icon} {link.label}
              </Nav.Link>
            ))}
          </Nav>
          <div className="d-flex align-items-center gap-3">
            <span className="text-muted">
              👤 {getRoleName()}
            </span>
            <Button variant="outline-danger" size="sm" onClick={logout}>
              🚪 Выйти
            </Button>
          </div>
        </BsNavbar.Collapse>
      </Container>
    </BsNavbar>
  );
}