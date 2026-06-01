'use client';
import { useState, useEffect  } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Container, Row, Col, Card, Form, Button, Alert } from 'react-bootstrap';

const API_URL = '/api';


export default function LoginPage() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
    const [checkingAuth, setCheckingAuth] = useState(true); // ← Проверяем авторизацию
  const router = useRouter();


// Проверка, авторизован ли пользователь уже
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const res = await fetch(`${API_URL}/auth/me`, {
          credentials: 'include', // Отправляем cookie
        });

        if (res.ok) {
          const data = await res.json();
          // Пользователь уже авторизован — редиректим на его страницу
          localStorage.setItem('role', data.role);

          switch (data.role) {
            case 'driver': router.push('/driver'); break;
            case 'guard': router.push('/guard'); break;
            case 'admin': router.push('/admin'); break;
            case 'owner': router.push('/owner'); break;
            case 'city': router.push('/city'); break;
            default: router.push('/driver');
          }
        }
      } catch (error) {
        console.error('Ошибка проверки авторизации:', error);
      } finally {
        setCheckingAuth(false);
      }
    };

    checkAuth();
  }, [router]);



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ phone, password })
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.detail || 'Ошибка входа');

      localStorage.setItem('role', data.role);
      router.push(`/${data.role}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };



  if (checkingAuth) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-100">
        <div className="spinner-border text-light" role="status">
          <span className="visually-hidden">Загрузка...</span>
        </div>
      </div>
    );
  }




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
                  <Form.Label>Логин</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder=""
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
                    placeholder=""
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
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}