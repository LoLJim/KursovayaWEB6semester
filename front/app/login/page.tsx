'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Alert, Button, Card, Form } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext';
import { getErrorText } from '../lib/api';
import { ROLE_HOME } from '../lib/format';

const DEMO_USERS = [
  ['+79123456789', 'Водитель'],
  ['+79998887766', 'Охранник'],
  ['+79551112233', 'Администратор'],
  ['+79774445566', 'Владелец'],
  ['+79000000001', 'Системный администратор'],
];

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Уже вошли — на свою страницу
  useEffect(() => {
    if (!loading && user) router.replace(ROLE_HOME[user.role]);
  }, [user, loading, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      const me = await login(phone, password);
      router.replace(ROLE_HOME[me.role]);
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <Card className="shadow border-0 rounded-4" style={{ width: '100%', maxWidth: 420 }}>
        <Card.Body className="p-4 p-md-5">
          <div className="text-center mb-4">
            <div style={{ fontSize: 48 }}>🚗</div>
            <h1 className="h3 fw-bold">Smart Parking</h1>
            <p className="text-muted mb-0">Войдите в свой аккаунт</p>
          </div>

          <Form onSubmit={submit}>
            <Form.Group className="mb-3">
              <Form.Label>Номер телефона</Form.Label>
              <Form.Control
                type="tel"
                placeholder="+79123456789"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="username"
                required
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Пароль</Form.Label>
              <Form.Control
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </Form.Group>

            {error && <Alert variant="danger">{error}</Alert>}

            <Button type="submit" variant="success" className="w-100 mb-3" disabled={busy}>
              {busy ? 'Вход...' : 'Войти'}
            </Button>

            <p className="text-center text-muted mb-0">
              Нет аккаунта? <Link href="/register">Зарегистрироваться</Link>
            </p>
          </Form>

          {process.env.NODE_ENV === 'development' && (
            <div className="mt-4 p-3 bg-light rounded small">
              <strong>Демо-пользователи</strong> (пароль — DEMO_PASSWORD из .env.mvp):
              {DEMO_USERS.map(([p, role]) => (
                <div key={p}>
                  <Button variant="link" size="sm" className="p-0" onClick={() => setPhone(p)}>
                    {p}
                  </Button>{' '}
                  — {role}
                </div>
              ))}
            </div>
          )}
        </Card.Body>
      </Card>
    </div>
  );
}
