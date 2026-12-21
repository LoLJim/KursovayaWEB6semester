'use client';
import { useEffect, useState } from 'react';
import {
  Container,
  Row,
  Col,
  Card,
  Form,
  Button,
  Table,
  Badge,
} from 'react-bootstrap';
import Navbar from '../components/Navbar';

const API_URL = '/api';

export default function AdminPage() {
  const [spots, setSpots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newSpot, setNewSpot] = useState({
    lat: 55.751,
    lng: 37.618,
    width: 4.5,
    height: 2.5,
    price_per_hour: 150,
  });

  useEffect(() => {
    fetchSpots();
  }, []);

  const fetchSpots = async () => {
    try {
      const res = await fetch(`${API_URL}/spots`, {
        credentials: 'include', // 👈 Отправляем cookie
      });
      const data = await res.json();
      setSpots(data);
    } catch (error) {
      console.error('Ошибка загрузки:', error);
    } finally {
      setLoading(false);
    }
  };

  const addSpot = async () => {
    try {
      const res = await fetch(`${API_URL}/admin/spots`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(newSpot),
      });
      if (res.ok) {
        fetchSpots();
        setNewSpot({
          lat: 55.751,
          lng: 37.618,
          width: 4.5,
          height: 2.5,
          price_per_hour: 150,
        });
      }
    } catch (error) {}
  };

  const updateStatus = async (id: number, status: string) => {
    try {
      await fetch(`${API_URL}/admin/spots/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      fetchSpots();
    } catch (error) {
      alert('Ошибка обновления');
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, string> = {
      free: 'success',
      booked: 'warning',
      occupied: 'danger',
      inactive: 'secondary',
    };
    const labels: Record<string, string> = {
      free: 'Свободно',
      booked: 'Забронировано',
      occupied: 'Занято',
      inactive: 'Неактивно',
    };
    return (
      <Badge bg={variants[status] || 'secondary'}>
        {labels[status] || status}
      </Badge>
    );
  };

  return (
    <>
      <Container className="py-4">
        <h1 className="mb-4">⚙️ Администратор</h1>

        <Row className="mb-5">
          <Col md={6}>
            <Card className="shadow-sm">
              <Card.Body>
                <Card.Title>➕ Добавить парковочное место</Card.Title>
                <Form>
                  <Row>
                    <Col md={6}>
                      <Form.Group className="mb-2">
                        <Form.Label>Широта</Form.Label>
                        <Form.Control
                          type="number"
                          step="0.001"
                          value={newSpot.lat}
                          onChange={(e) =>
                            setNewSpot({
                              ...newSpot,
                              lat: parseFloat(e.target.value),
                            })
                          }
                        />
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group className="mb-2">
                        <Form.Label>Долгота</Form.Label>
                        <Form.Control
                          type="number"
                          step="0.001"
                          value={newSpot.lng}
                          onChange={(e) =>
                            setNewSpot({
                              ...newSpot,
                              lng: parseFloat(e.target.value),
                            })
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                  <Row>
                    <Col md={6}>
                      <Form.Group className="mb-2">
                        <Form.Label>Ширина (м)</Form.Label>
                        <Form.Control
                          type="number"
                          step="0.5"
                          value={newSpot.width}
                          onChange={(e) =>
                            setNewSpot({
                              ...newSpot,
                              width: parseFloat(e.target.value),
                            })
                          }
                        />
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group className="mb-2">
                        <Form.Label>Высота (м)</Form.Label>
                        <Form.Control
                          type="number"
                          step="0.5"
                          value={newSpot.height}
                          onChange={(e) =>
                            setNewSpot({
                              ...newSpot,
                              height: parseFloat(e.target.value),
                            })
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                  <Form.Group className="mb-3">
                    <Form.Label>Цена (₽/час)</Form.Label>
                    <Form.Control
                      type="number"
                      value={newSpot.price_per_hour}
                      onChange={(e) =>
                        setNewSpot({
                          ...newSpot,
                          price_per_hour: parseFloat(e.target.value),
                        })
                      }
                    />
                  </Form.Group>
                  <Button variant="success" onClick={addSpot}>
                    Добавить
                  </Button>
                </Form>
              </Card.Body>
            </Card>
          </Col>
        </Row>

        <Card className="shadow-sm">
          <Card.Body>
            <Card.Title>📋 Список парковочных мест</Card.Title>
            {loading ? (
              <div className="text-center py-4">
                <div className="spinner-border text-success" role="status">
                  <span className="visually-hidden">Загрузка...</span>
                </div>
              </div>
            ) : (
              <Table responsive striped hover>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Координаты</th>
                    <th>Размер</th>
                    <th>Цена</th>
                    <th>Статус</th>
                    <th>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {spots.map((spot: any) => (
                    <tr key={spot.id}>
                      <td>{spot.id}</td>
                      <td>
                        {spot.lat}, {spot.lng}
                      </td>
                      <td>
                        {spot.width}×{spot.height} м
                      </td>
                      <td>{spot.price_per_hour} ₽/час</td>
                      <td>{getStatusBadge(spot.status)}</td>
                      <td>
                        {spot.status !== 'inactive' ? (
                          <Button
                            variant="outline-secondary"
                            size="sm"
                            onClick={() => updateStatus(spot.id, 'inactive')}
                          >
                            Отключить
                          </Button>
                        ) : (
                          <Button
                            variant="outline-success"
                            size="sm"
                            onClick={() => updateStatus(spot.id, 'free')}
                          >
                            Включить
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card.Body>
        </Card>
        <Row className="mt-5">
          <Card className="shadow-sm">
            <Button
              variant="outline-primary"
              onClick={() => (window.location.href = '/admin/users')}
            >
              👥 Управление пользователями
            </Button>
          </Card>
        </Row>
      </Container>
    </>
  );
}
