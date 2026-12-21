'use client';
import { useEffect, useState } from 'react';
import {
  Container,
  Row,
  Col,
  Card,
  Button,
  Alert,
  Table,
  Form,
  Modal,
} from 'react-bootstrap';
import Navbar from '../components/Navbar';

const API_URL = '/api';

export default function GuardPage() {
  const [violations, setViolations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: string } | null>(
    null
  );
  const [showModal, setShowModal] = useState(false);
  const [spots, setSpots] = useState([]);
  const [newViolation, setNewViolation] = useState({
    spot_id: '',
    detected_plate: '',
    booked_plate: '',
  });

  // Загрузка нарушений
  const fetchViolations = async () => {
    try {
      const res = await fetch(`${API_URL}/guard/violations`, {
        credentials: 'include',
      });
      const data = await res.json();
      setViolations(data);
    } catch (error) {
      console.error('Ошибка загрузки:', error);
    } finally {
      setLoading(false);
    }
  };

  // Загрузка мест для выбора
  const fetchSpots = async () => {
    try {
      const res = await fetch(`${API_URL}/spots`);
      const data = await res.json();
      setSpots(data);
    } catch (error) {
      console.error('Ошибка загрузки мест:', error);
    }
  };

  useEffect(() => {
    fetchViolations();
    fetchSpots();
    const interval = setInterval(fetchViolations, 10000);
    return () => clearInterval(interval);
  }, []);

  // Создание нарушения
  const handleCreateViolation = async () => {
    if (!newViolation.spot_id || !newViolation.detected_plate) {
      setMessage({ text: '❌ Заполните все поля', type: 'danger' });
      return;
    }

    try {
      const res = await fetch(`${API_URL}/guard/violations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(newViolation),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.detail || 'Ошибка создания');
      }

      setMessage({ text: '✅ Нарушение успешно создано!', type: 'success' });
      setShowModal(false);
      setNewViolation({ spot_id: '', detected_plate: '', booked_plate: '' });
      fetchViolations();
    } catch (err: any) {
      setMessage({ text: `❌ ${err.message}`, type: 'danger' });
    } finally {
      setTimeout(() => setMessage(null), 3000);
    }
  };

  // Разрешение нарушения
  const resolveViolation = async (id: number, action: string) => {
    try {
      const res = await fetch(
        `${API_URL}/guard/violations/${id}/resolve?action=${action}`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );
      if (res.ok) {
        setMessage({
          text: `✅ Нарушение ${action === 'confirm' ? 'подтверждено' : 'оштрафовано'}!`,
          type: 'success',
        });
        fetchViolations();
      }
    } catch (error) {
      setMessage({ text: '❌ Ошибка при обработке', type: 'danger' });
    } finally {
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const getStatusBadge = (resolved: boolean, action: string) => {
    if (resolved) {
      if (action === 'confirm') return <Badge bg="success">Подтверждено</Badge>;
      if (action === 'fine') return <Badge bg="danger">Штраф</Badge>;
      return <Badge bg="secondary">Разрешено</Badge>;
    }
    return <Badge bg="warning">На рассмотрении</Badge>;
  };

  return (
    <>
      <Container className="py-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h1 className="mb-0">🛡️ Охранник - Нарушения</h1>
          <Button variant="primary" onClick={() => setShowModal(true)}>
            ➕ Создать нарушение
          </Button>
        </div>

        {message && (
          <Alert variant={message.type} className="mb-4">
            {message.text}
          </Alert>
        )}

        <Row>
          <Col>
            <Card className="shadow-sm">
              <Card.Body>
                <Card.Title>📋 Список нарушений</Card.Title>
                {loading ? (
                  <div className="text-center py-4">
                    <div className="spinner-border text-success" role="status">
                      <span className="visually-hidden">Загрузка...</span>
                    </div>
                  </div>
                ) : violations.length === 0 ? (
                  <div className="text-center py-4 text-muted">
                    🎉 Нарушений нет. Хорошая работа!
                  </div>
                ) : (
                  <Table responsive striped hover>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Место</th>
                        <th>Распознанный номер</th>
                        <th>Ожидаемый номер</th>
                        <th>Время</th>
                        <th>Статус</th>
                        <th>Действия</th>
                      </tr>
                    </thead>
                    <tbody>
                      {violations.map((v: any) => (
                        <tr key={v.id}>
                          <td>{v.id}</td>
                          <td>#{v.spot_id}</td>
                          <td>
                            <strong>{v.detected_plate}</strong>
                          </td>
                          <td>{v.booked_plate || '—'}</td>
                          <td>
                            {(() => {
                              const date = new Date(v.timestamp);
                              const moscowDate = new Date(
                                date.getTime() + 3 * 60 * 60 * 1000
                              );
                              return moscowDate.toLocaleString('ru-RU');
                            })()}
                          </td>
                          <td>{getStatusBadge(v.resolved, v.guard_action)}</td>
                          <td>
                            {!v.resolved && (
                              <div className="d-flex gap-2">
                                <Button
                                  variant="success"
                                  size="sm"
                                  onClick={() =>
                                    resolveViolation(v.id, 'confirm')
                                  }
                                >
                                  ✅ Подтвердить
                                </Button>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  onClick={() => resolveViolation(v.id, 'fine')}
                                >
                                  💰 Штраф
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>

        {/* Модальное окно создания нарушения */}
        <Modal show={showModal} onHide={() => setShowModal(false)}>
          <Modal.Header closeButton>
            <Modal.Title>➕ Создать нарушение</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form>
              <Form.Group className="mb-3">
                <Form.Label>Парковочное место</Form.Label>
                <Form.Select
                  value={newViolation.spot_id}
                  onChange={(e) =>
                    setNewViolation({
                      ...newViolation,
                      spot_id: e.target.value,
                    })
                  }
                >
                  <option value="">Выберите место</option>
                  {spots.map((spot: any) => (
                    <option key={spot.id} value={spot.id}>
                      Место #{spot.id} - {spot.status}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Распознанный номер автомобиля</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="А123ВС77"
                  value={newViolation.detected_plate}
                  onChange={(e) =>
                    setNewViolation({
                      ...newViolation,
                      detected_plate: e.target.value.toUpperCase(),
                    })
                  }
                />
                <Form.Text className="text-muted">
                  Формат: буква, 3 цифры, 2 буквы, 2-3 цифры (А123ВС77)
                </Form.Text>
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>
                  Ожидаемый номер (если было бронирование)
                </Form.Label>
                <Form.Control
                  type="text"
                  placeholder="Х999ХХ99 (оставьте пустым, если брони не было)"
                  value={newViolation.booked_plate}
                  onChange={(e) =>
                    setNewViolation({
                      ...newViolation,
                      booked_plate: e.target.value.toUpperCase(),
                    })
                  }
                />
              </Form.Group>
            </Form>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              Отмена
            </Button>
            <Button variant="danger" onClick={handleCreateViolation}>
              Создать нарушение
            </Button>
          </Modal.Footer>
        </Modal>
      </Container>
    </>
  );
}

// Добавим Badge (если не импортирован)
import { Badge } from 'react-bootstrap';
