'use client';
import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Container, Row, Col, Card, Form, Button, Alert, Modal } from 'react-bootstrap';

const API_URL = 'http://localhost:8000/api';

export default function LoginPage() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Состояния для распознавания
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const router = useRouter();

  // Выбор фото из проводника
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Показать превью
    const reader = new FileReader();
    reader.onloadend = () => {
      setSelectedImage(reader.result as string);
    };
    reader.readAsDataURL(file);

    // Отправить на распознавание
    recognizePlate(file);
  };

  // Распознавание номера
  const recognizePlate = async (file: File) => {
    setRecognizing(true);
    setUploadMessage('Распознавание...');

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(`${API_URL}/ocr/recognize`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      const data = await response.json();

      if (response.ok && data.detected_plate) {
        setPhone(data.detected_plate);
        setUploadMessage(`✅ Распознан номер: ${data.detected_plate}`);

        // Закрываем модальное окно через 1.5 секунды
        setTimeout(() => {
          setShowUploadModal(false);
          setSelectedImage(null);
          setUploadMessage('');
        }, 1500);
      } else if (response.ok && !data.detected_plate) {
        setUploadMessage('❌ Номер не распознан. Попробуйте другое фото');
      } else {
        setUploadMessage(`❌ ${data.detail || 'Ошибка распознавания'}`);
      }
    } catch (error) {
      console.error('Ошибка распознавания:', error);
      setUploadMessage('❌ Ошибка подключения к серверу');
    } finally {
      setRecognizing(false);
    }
  };

  // Открыть диалог выбора файла
  const openFilePicker = () => {
    setSelectedImage(null);
    setUploadMessage('');
    setShowUploadModal(true);
  };

  // Закрыть модальное окно
  const closeUploadModal = () => {
    setShowUploadModal(false);
    setSelectedImage(null);
    setUploadMessage('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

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

  return (
    <Container fluid className="min-vh-100 d-flex align-items-center justify-content-center py-5">
      <Row className="w-100 justify-content-center">
        <Col md={6} lg={4}>
          <Card className="shadow-lg border-0 rounded-4">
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
                  <div className="d-flex gap-2">
                    <Form.Control
                      type="text"
                      placeholder="+79123456789"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                      size="lg"
                      className="flex-grow-1"
                    />
                    <Button
                      variant="outline-secondary"
                      size="lg"
                      onClick={openFilePicker}
                      title="Распознать номер по фото"
                    >
                      📷
                    </Button>
                  </div>
                  <Form.Text className="text-muted">
                    Введите номер вручную или нажмите 📷 для распознавания по фото
                  </Form.Text>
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

      {/* Модальное окно для загрузки фото */}
      <Modal show={showUploadModal} onHide={closeUploadModal} centered>
        <Modal.Header closeButton>
          <Modal.Title>📷 Распознавание номера</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            onChange={handleFileSelect}
            style={{ display: 'none' }}
          />

          {!selectedImage ? (
            <div className="text-center py-4">
              <Button
                variant="primary"
                onClick={() => fileInputRef.current?.click()}
                disabled={recognizing}
                className="mb-3"
              >
                📁 Выбрать фото
              </Button>
              <p className="text-muted small mb-0">
                Поддерживаются форматы: JPG, PNG
              </p>
            </div>
          ) : (
            <div className="text-center">
              <img
                src={selectedImage}
                alt="Preview"
                style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px', marginBottom: '12px' }}
              />
              {uploadMessage && (
                <div className={`alert ${uploadMessage.includes('✅') ? 'alert-success' : 'alert-danger'} py-2`}>
                  {uploadMessage}
                </div>
              )}
              {recognizing && (
                <div className="text-center">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Загрузка...</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={closeUploadModal}>
            Закрыть
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
}