'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Container, Row, Col, Card, Form, Button, Alert } from 'react-bootstrap';

const API_URL = 'http://localhost:8000/api';

export default function LoginPage() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password })
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.detail || 'Ошибка входа');

      localStorage.setItem('token', data.access_token);
      localStorage.setItem('role', data.role);
      router.push(`/${data.role}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container fluid className="min-vh-100 d-flex align-items-center justify-content-center py-5">
      <Row className="w-100 justify-content-center">
        <Col md={6} lg={4}>
          <Card className="shadow-lg border-0 rounded-4 animate-fadeIn">
            <Card.Body className="p-5">
              <div className="text-center mb-4">
                <div className="bg-success rounded-circle d-inline-flex align-items-center justify-content-center mb-3" style={{ width: 80, height: 80 }}>
                  <span style={{ fontSize: 40 }}>🚗</span>
                </div>
                <h2 className="fw-bold text-dark">Smart Parking</h2>
                <p className="text-muted">Войдите в свой аккаунт</p>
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

                <Form.Group className="mb-4">
                  <Form.Label>🔒 Пароль</Form.Label>
                  <Form.Control
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    size="lg"
                  />
                </Form.Group>

                {error && <Alert variant="danger">{error}</Alert>}

                <Button
                  type="submit"
                  variant="success"
                  size="lg"
                  className="w-100 mb-3"
                  disabled={loading}
                >
                  {loading ? 'Вход...' : 'Войти →'}
                </Button>

                <p className="text-center text-muted">
                  Нет аккаунта?{' '}
                  <Link href="/register" className="text-success text-decoration-none">
                    Зарегистрироваться
                  </Link>
                </p>
              </Form>

              <div className="mt-4 p-3 bg-light rounded">
                <p className="text-center text-muted small mb-0">
                  <strong>Тестовые данные:</strong><br/>
                  Телефон: +79123456789<br/>
                  Пароль: test
                </p>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}