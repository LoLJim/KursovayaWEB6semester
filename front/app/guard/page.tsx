'use client';
import { useEffect, useState } from 'react';
import { Container, Row, Col, Card, Button, Badge, Alert } from 'react-bootstrap';
import Navbar from '../components/Navbar';

const API_URL = 'http://localhost:8000/api';

export default function GuardPage() {
  const [violations, setViolations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState('');

  useEffect(() => {
    setToken(localStorage.getItem('token') || '');
    fetchViolations();
  }, []);

  const fetchViolations = async () => {
    try {
      const res = await fetch(`${API_URL}/guard/violations`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setViolations(data);
    } catch (error) {
      console.error('Ошибка загрузки:', error);
    } finally {
      setLoading(false);
    }
  };

  const resolveViolation = async (id: number, action: string) => {
    try {
      await fetch(`${API_URL}/guard/violations/${id}/resolve?action=${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchViolations();
    } catch (error) {
      alert('Ошибка');
    }
  };

  return (
    <>
      <Navbar />
      <Container className="py-4">
        <h1 className="mb-4">🛡️ Охранник - Нарушения</h1>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-success" role="status">
              <span className="visually-hidden">Загрузка...</span>
            </div>
          </div>
        ) : violations.length === 0 ? (
          <Alert variant="success">Нет нарушений ✅</Alert>
        ) : (
          <Row>
            {violations.map((v: any) => (
              <Col md={6} lg={4} key={v.id} className="mb-4">
                <Card className="shadow-sm h-100">
                  <Card.Body>
                    <Card.Title className="text-danger">⚠️ Нарушение #{v.id}</Card.Title>
                    <div className="mb-3">
                      <p><strong>📍 Место:</strong> #{v.spot_id}</p>
                      <p><strong>🚗 Ожидался:</strong> {v.booked_plate || '—'}</p>
                      <p><strong>🚙 Приехал:</strong> {v.detected_plate}</p>
                      <p><strong>🕐 Время:</strong> {new Date(v.timestamp).toLocaleString()}</p>
                    </div>
                    <div className="d-flex gap-2">
                      <Button
                        variant="success"
                        size="sm"
                        onClick={() => resolveViolation(v.id, 'confirm')}
                      >
                        ✅ Подтвердить
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => resolveViolation(v.id, 'fine')}
                      >
                        💰 Выписать штраф
                      </Button>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </Container>
    </>
  );
}