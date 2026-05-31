'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Container, Row, Col, Card, Form, Button, Alert } from 'react-bootstrap';

const API_URL = 'http://localhost:8000/api';

export default function RegisterPage() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('driver');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password, role, consent_pd: true })
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.detail || 'Ошибка регистрации');

      localStorage.setItem('token', data.access_token);
      localStorage.setItem('role', data.role);
      router.push(`/${data.role}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const roles = [
    { value: 'driver', label: 'Водитель', icon: '🚗' },
    { value: 'guard', label: 'Охранник', icon: '🛡️' },
    { value: 'admin', label: 'Администратор', icon: '⚙️' },
    { value: 'owner', label: 'Владелец', icon: '📊' },
    { value: 'city', label: 'Городские власти', icon: '🏛️' },
  ];

  return (
    <Container fluid className="min-vh-100 d-flex align-items-center justify-content-center py-5">
      <Row className="w-100 justify-content-center">
        <Col md={6} lg={4}>
          <Card className="shadow-lg border-0 rounded-4 animate-fadeIn">
            <Card.Body className="p-5">
              <div className="text-center mb-4">
                <div className="bg-success rounded-circle d-inline-flex align-items-center justify-content-center mb-3" style={{ width: 80, height: 80 }}>
                  <span style={{ fontSize: 40 }}>📝</span>
                </div>
                <h2 className="fw-bold text-dark">Регистрация</h2>
                <p className="text-muted">Создайте новый аккаунт</p>
              </div>

              <Form onSubmit={handleSubmit}>
                <Form.Group className="mb-3">
                  <Form.Label>📞 Номер телефона</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="+79123456789"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    size="lg"
                  />
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label>🔒 Пароль</Form.Label>
                  <Form.Control
                    type="password"
                    placeholder="минимум 4 символа"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={4}
                    size="lg"
                  />
                </Form.Group>

                <Form.Group className="mb-4">
                  <Form.Label>👤 Роль</Form.Label>
                  <Form.Select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    size="lg"
                  >
                    {roles.map(r => (
                      <option key={r.value} value={r.value}>{r.icon} {r.label}</option>
                    ))}
                  </Form.Select>
                </Form.Group>

                {error && <Alert variant="danger">{error}</Alert>}

                <Button
                  type="submit"
                  variant="success"
                  size="lg"
                  className="w-100 mb-3"
                  disabled={loading}
                >
                  {loading ? 'Регистрация...' : 'Зарегистрироваться →'}
                </Button>

                <p className="text-center text-muted">
                  Уже есть аккаунт?{' '}
                  <Link href="/login" className="text-success text-decoration-none">
                    Войти
                  </Link>
                </p>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}