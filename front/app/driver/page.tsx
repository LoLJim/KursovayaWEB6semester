'use client';
import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Container, Row, Col, Card, Form, Button, Alert } from 'react-bootstrap';
import Navbar from '../components/Navbar';

const ParkingMap = dynamic(() => import('../components/Map'), {
  ssr: false,
  loading: () => (
    <div className="d-flex justify-content-center align-items-center" style={{ height: '500px' }}>
      <div className="spinner-border text-success" role="status">
        <span className="visually-hidden">Загрузка...</span>
      </div>
    </div>
  ),
});

const API_URL = 'http://localhost:8000/api';

export default function DriverPage() {
  const [selectedSpot, setSelectedSpot] = useState<any>(null);
  const [carNumber, setCarNumber] = useState('');
  const [message, setMessage] = useState<{ text: string; type: string } | null>(null);
  const [bookingId, setBookingId] = useState<number | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    setToken(localStorage.getItem('token'));
  }, []);

  const showMessage = (text: string, type: 'success' | 'danger' | 'info') => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 5000);
  };

  const handleBook = async () => {
    if (!selectedSpot || !carNumber || !token) {
      showMessage('Заполните все поля', 'danger');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/bookings/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ spot_id: selectedSpot.id, vehicle_number: carNumber })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);

      setBookingId(data.id);
      showMessage(`✅ Место ${selectedSpot.id} успешно забронировано!`, 'success');
      setSelectedSpot(null);
      setCarNumber('');
    } catch (err: any) {
      showMessage(`❌ ${err.message}`, 'danger');
    }
  };

  const handleEnter = async () => {
    if (!bookingId || !token) return;
    try {
      const res = await fetch(`${API_URL}/bookings/${bookingId}/enter`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Ошибка въезда');
      showMessage('🚗 Въезд разрешён!', 'success');
    } catch (err: any) {
      showMessage(`❌ ${err.message}`, 'danger');
    }
  };

  const handleExit = async () => {
    if (!bookingId || !token) return;
    try {
      const res = await fetch(`${API_URL}/bookings/${bookingId}/exit`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Ошибка выезда');
      showMessage('👋 Выезд завершён. Спасибо!', 'success');
      setBookingId(null);
    } catch (err: any) {
      showMessage(`❌ ${err.message}`, 'danger');
    }
  };

  return (
    <>
      <Navbar />
      <Container className="py-4">
        <Row className="mb-4">
          <Col>
            <div className="bg-success bg-opacity-10 rounded-4 p-4">
              <h1 className="display-6 fw-bold text-success">Водитель</h1>
              <p className="text-muted mb-0">Выберите свободное место на карте и забронируйте его</p>
            </div>
          </Col>
        </Row>

        <Row className="mb-4">
          <Col>
            <ParkingMap onSpotSelect={setSelectedSpot} />
          </Col>
        </Row>

        {message && (
          <Row className="mb-4">
            <Col>
              <Alert variant={message.type} className="mb-0">
                {message.text}
              </Alert>
            </Col>
          </Row>
        )}

        {selectedSpot && (
          <Row className="mb-4">
            <Col md={8} className="mx-auto">
              <Card className="shadow-sm border-0 rounded-4">
                <Card.Body className="p-4">
                  <h3 className="mb-3">📍 Место #{selectedSpot.id}</h3>
                  <Row className="mb-3">
                    <Col md={6}>
                      <div className="bg-light rounded-3 p-3 text-center">
                        <div className="text-muted small">💰 Цена</div>
                        <div className="h3 text-success fw-bold mb-0">{selectedSpot.price_per_hour} ₽/час</div>
                      </div>
                    </Col>
                    <Col md={6}>
                      <div className="bg-light rounded-3 p-3 text-center">
                        <div className="text-muted small">📏 Размер</div>
                        <div className="h3 fw-bold mb-0">{selectedSpot.width}×{selectedSpot.height} м</div>
                      </div>
                    </Col>
                  </Row>
                  <div className="d-flex gap-3">
                    <Form.Control
                      type="text"
                      placeholder="Номер автомобиля (А123ВС77)"
                      value={carNumber}
                      onChange={e => setCarNumber(e.target.value)}
                      size="lg"
                    />
                    <Button variant="success" size="lg" onClick={handleBook}>
                      Забронировать
                    </Button>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        )}

        {bookingId && (
          <Row>
            <Col md={8} className="mx-auto">
              <Card className="bg-warning bg-opacity-10 border-warning rounded-4">
                <Card.Body className="p-4 text-center">
                  <h5 className="mb-3">🎫 Активное бронирование #{bookingId}</h5>
                  <div className="d-flex gap-3 justify-content-center">
                    <Button variant="primary" size="lg" onClick={handleEnter}>
                      🚪 Въехать
                    </Button>
                    <Button variant="secondary" size="lg" onClick={handleExit}>
                      🏁 Выехать
                    </Button>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        )}
      </Container>
    </>
  );
}