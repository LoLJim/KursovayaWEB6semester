'use client';
import { useEffect, useState } from 'react';
import { Container, Row, Col, Card } from 'react-bootstrap';
import Navbar from '../components/Navbar';

const API_URL = 'http://localhost:8000/api';

export default function CityPage() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API_URL}/city/stats`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setStats(data);
    } catch (error) {
      console.error('Ошибка загрузки:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Navbar />
      <Container className="py-4">
        <h1 className="mb-4">🏛️ Городские власти - Статистика</h1>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-success" role="status">
              <span className="visually-hidden">Загрузка...</span>
            </div>
          </div>
        ) : stats && (
          <Row>
            <Col md={4} className="mb-4">
              <Card className="shadow-sm border-0 bg-primary bg-opacity-10">
                <Card.Body className="text-center">
                  <h2 className="display-4">{stats.total_bookings}</h2>
                  <p className="text-muted mb-0">Всего бронирований</p>
                </Card.Body>
              </Card>
            </Col>
            <Col md={4} className="mb-4">
              <Card className="shadow-sm border-0 bg-warning bg-opacity-10">
                <Card.Body className="text-center">
                  <h2 className="display-4">{stats.active_bookings}</h2>
                  <p className="text-muted mb-0">Активных бронирований</p>
                </Card.Body>
              </Card>
            </Col>
            <Col md={4} className="mb-4">
              <Card className="shadow-sm border-0 bg-success bg-opacity-10">
                <Card.Body className="text-center">
                  <h2 className="display-4">{stats.total_spots}</h2>
                  <p className="text-muted mb-0">Всего парковочных мест</p>
                </Card.Body>
              </Card>
            </Col>
            <Col md={6} className="mb-4">
              <Card className="shadow-sm border-0 bg-danger bg-opacity-10">
                <Card.Body className="text-center">
                  <h2 className="display-4">{stats.occupied_spots}</h2>
                  <p className="text-muted mb-0">Занято мест</p>
                </Card.Body>
              </Card>
            </Col>
            <Col md={6} className="mb-4">
              <Card className="shadow-sm border-0 bg-info bg-opacity-10">
                <Card.Body className="text-center">
                  <h2 className="display-4">{stats.free_spots}</h2>
                  <p className="text-muted mb-0">Свободно мест</p>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        )}
      </Container>
    </>
  );
}