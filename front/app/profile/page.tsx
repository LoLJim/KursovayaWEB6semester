'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Container,
  Row,
  Col,
  Card,
  Form,
  Button,
  Alert,
} from 'react-bootstrap';

const API_URL = '/api';

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({
    id: '',
    phone: '',
    email: '',
    first_name: '',
    last_name: '',
    role: '',
    created_at: '',
  });
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    email: '',
  });
  const [message, setMessage] = useState<{ text: string; type: string } | null>(
    null
  );

  // Загрузка профиля
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await fetch(`${API_URL}/auth/profile`, {
          credentials: 'include',
        });
        if (!res.ok) {
          router.push('/login');
          return;
        }
        const data = await res.json();
        setProfile(data);
        setFormData({
          first_name: data.first_name || '',
          last_name: data.last_name || '',
          phone: data.phone || '',
          email: data.email || '',
        });
      } catch (error) {
        console.error('Ошибка загрузки профиля:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [router]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      const res = await fetch(`${API_URL}/auth/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Ошибка сохранения');

      setProfile(data);
      setMessage({ text: '✅ Профиль успешно обновлён!', type: 'success' });

      // Обновляем роль в localStorage (на случай, если она изменилась)
      if (data.role) {
        localStorage.setItem('role', data.role);
      }
    } catch (err: any) {
      setMessage({ text: `❌ ${err.message}`, type: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  const getRoleName = (role: string) => {
    const roles: Record<string, string> = {
      driver: 'Водитель',
      guard: 'Охранник',
      admin: 'Администратор',
      owner: 'Владелец',
      city: 'Городские власти',
    };
    return roles[role] || role;
  };

  if (loading) {
    return (
      <Container className="py-5 text-center">
        <div className="spinner-border text-success" role="status">
          <span className="visually-hidden">Загрузка...</span>
        </div>
      </Container>
    );
  }

  return (
    <Container className="py-4">
      <Row className="justify-content-center">
        <Col lg={8}>
          <Card className="shadow-lg border-0 rounded-4">
            <Card.Body className="p-4 p-md-5">
              <div className="text-center mb-4">
                <div
                  className="bg-success rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
                  style={{ width: 80, height: 80 }}
                >
                  <span className="text-white" style={{ fontSize: 40 }}>
                    👤
                  </span>
                </div>
                <h2 className="fw-bold text-dark">Личный кабинет</h2>
                <p className="text-muted">Управляйте своими данными</p>
              </div>

              {message && (
                <Alert variant={message.type} className="mb-4">
                  {message.text}
                </Alert>
              )}

              <Form onSubmit={handleSubmit}>
                <Row>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>Имя</Form.Label>
                      <Form.Control
                        type="text"
                        name="first_name"
                        placeholder="Введите имя"
                        value={formData.first_name}
                        onChange={handleChange}
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>Фамилия</Form.Label>
                      <Form.Control
                        type="text"
                        name="last_name"
                        placeholder="Введите фамилию"
                        value={formData.last_name}
                        onChange={handleChange}
                      />
                    </Form.Group>
                  </Col>
                </Row>

                <Form.Group className="mb-3">
                  <Form.Label>Логин</Form.Label>
                  <Form.Control
                    type="text"
                    name="phone"
                    placeholder="Логин"
                    value={formData.phone}
                    onChange={handleChange}
                  />
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label>✉️ Email</Form.Label>
                  <Form.Control
                    type="email"
                    name="email"
                    placeholder="example@mail.com"
                    value={formData.email}
                    onChange={handleChange}
                  />
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label>🔑 Роль</Form.Label>
                  <Form.Control
                    type="text"
                    value={getRoleName(profile.role)}
                    disabled
                    className="bg-light"
                  />
                  <Form.Text className="text-muted">
                    Роль нельзя изменить. Обратитесь к администратору.
                  </Form.Text>
                </Form.Group>

                <Form.Group className="mb-4">
                  <Form.Label>📅 Дата регистрации</Form.Label>
                  <Form.Control
                    type="text"
                    value={
                      profile.created_at
                        ? (() => {
                            const date = new Date(profile.created_at);
                            const moscowDate = new Date(
                              date.getTime() + 3 * 60 * 60 * 1000
                            );
                            return moscowDate.toLocaleDateString('ru-RU');
                          })()
                        : ''
                    }
                    disabled
                    className="bg-light"
                  />
                </Form.Group>

                <div className="d-flex gap-3">
                  <Button
                    type="submit"
                    variant="success"
                    size="lg"
                    disabled={saving}
                    className="flex-grow-1"
                  >
                    {saving ? 'Сохранение...' : '💾 Сохранить изменения'}
                  </Button>
                  <Button
                    variant="outline-secondary"
                    size="lg"
                    onClick={() => {
                      const role = localStorage.getItem('role');
                      router.push(`/${role}`);
                    }}
                  >
                    Назад
                  </Button>
                </div>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
