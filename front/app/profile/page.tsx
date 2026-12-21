'use client';
import { useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row } from 'react-bootstrap';
import RoleGuard from '../components/RoleGuard';
import { useAuth } from '../context/AuthContext';
import { api, getErrorText } from '../lib/api';
import { ALL_ROLES, ROLE_LABELS, formatDate } from '../lib/format';
import type { User } from '../lib/types';

export default function ProfilePage() {
  return (
    <RoleGuard roles={ALL_ROLES}>
      <ProfileContent />
    </RoleGuard>
  );
}

function ProfileContent() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    first_name: user!.first_name,
    last_name: user!.last_name,
    email: user!.email ?? '',
    vehicle_number: user!.vehicle_number ?? '',
  });
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);

    try {
      const updated = await api.put<User>('/auth/profile', form);
      setUser(updated);
      setMessage({ type: 'success', text: 'Профиль сохранён' });
    } catch (err) {
      setMessage({ type: 'danger', text: getErrorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container className="py-4" style={{ maxWidth: 720 }}>
      <Card className="shadow-sm border-0">
        <Card.Body className="p-4">
          <h1 className="h4 mb-4">Профиль</h1>

          {message && <Alert variant={message.type}>{message.text}</Alert>}

          <Form onSubmit={submit}>
            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Фамилия</Form.Label>
                  <Form.Control
                    value={form.last_name}
                    onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Имя</Form.Label>
                  <Form.Control
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3">
              <Form.Label>Email</Form.Label>
              <Form.Control
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Form.Group>

            {user!.role === 'driver' && (
              <Form.Group className="mb-3">
                <Form.Label>Номер автомобиля</Form.Label>
                <Form.Control
                  placeholder="А123ВС44"
                  value={form.vehicle_number}
                  onChange={(e) => setForm({ ...form, vehicle_number: e.target.value.toUpperCase() })}
                />
              </Form.Group>
            )}

            <Row className="mb-4 small text-muted">
              <Col sm={4}>Телефон: {user!.phone}</Col>
              <Col sm={4}>Роль: {ROLE_LABELS[user!.role]}</Col>
              <Col sm={4}>С нами с {formatDate(user!.created_at)}</Col>
            </Row>

            <Button type="submit" variant="success" disabled={busy}>
              {busy ? 'Сохранение...' : 'Сохранить'}
            </Button>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
}
