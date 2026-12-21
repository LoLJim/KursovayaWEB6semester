'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext';
import { api, getErrorText } from '../lib/api';
import { ROLE_HOME } from '../lib/format';

const EMPTY = {
  last_name: '',
  first_name: '',
  phone: '',
  email: '',
  vehicle_number: '',
  password: '',
  password_confirm: '',
  consent_pd: false,
};

type Field = keyof typeof EMPTY;

export default function RegisterPage() {
  const { user, loading, refresh } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace(ROLE_HOME[user.role]);
  }, [user, loading, router]);

  const set = (field: Field) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  // Быстрые проверки до отправки; основные — на backend
  const validate = (): string => {
    if (form.password.length < 8) return 'Пароль — не меньше 8 символов';
    if (form.password !== form.password_confirm) return 'Пароли не совпадают';
    if (!form.consent_pd) return 'Необходимо согласие на обработку персональных данных';
    return '';
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    setBusy(true);
    setError('');

    try {
      await api.post('/auth/register', {
        ...form,
        email: form.email.trim() || null,
        vehicle_number: form.vehicle_number.trim() || null,
      });
      await refresh();
      router.replace('/driver');
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <Card className="shadow border-0 rounded-4" style={{ width: '100%', maxWidth: 640 }}>
        <Card.Body className="p-4 p-md-5">
          <h1 className="h3 fw-bold text-center mb-4">Регистрация водителя</h1>

          <Form onSubmit={submit} noValidate>
            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Фамилия *</Form.Label>
                  <Form.Control value={form.last_name} onChange={set('last_name')} required />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Имя *</Form.Label>
                  <Form.Control value={form.first_name} onChange={set('first_name')} required />
                </Form.Group>
              </Col>
            </Row>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Телефон *</Form.Label>
                  <Form.Control
                    type="tel"
                    placeholder="+79123456789"
                    value={form.phone}
                    onChange={set('phone')}
                    autoComplete="tel"
                    required
                  />
                  <Form.Text>Используется для входа</Form.Text>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Email</Form.Label>
                  <Form.Control type="email" value={form.email} onChange={set('email')} />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3">
              <Form.Label>Номер автомобиля</Form.Label>
              <Form.Control
                placeholder="А123ВС44"
                value={form.vehicle_number}
                onChange={(e) => setForm({ ...form, vehicle_number: e.target.value.toUpperCase() })}
              />
              <Form.Text>Можно указать позже — при бронировании</Form.Text>
            </Form.Group>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Пароль *</Form.Label>
                  <Form.Control
                    type="password"
                    value={form.password}
                    onChange={set('password')}
                    autoComplete="new-password"
                    required
                  />
                  <Form.Text>Не меньше 8 символов</Form.Text>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Повторите пароль *</Form.Label>
                  <Form.Control
                    type="password"
                    value={form.password_confirm}
                    onChange={set('password_confirm')}
                    autoComplete="new-password"
                    required
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Check
              className="mb-3"
              id="consent"
              label="Даю согласие на обработку персональных данных"
              checked={form.consent_pd}
              onChange={set('consent_pd')}
            />

            {error && <Alert variant="danger">{error}</Alert>}

            <Button type="submit" variant="success" className="w-100 mb-3" disabled={busy}>
              {busy ? 'Регистрация...' : 'Зарегистрироваться'}
            </Button>

            <p className="text-center text-muted mb-0">
              Уже есть аккаунт? <Link href="/login">Войти</Link>
            </p>
          </Form>
        </Card.Body>
      </Card>
    </div>
  );
}
