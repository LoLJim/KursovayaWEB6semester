'use client';
import { useEffect, useState } from 'react';
import { Alert, Card, Col, Container, Form, Row } from 'react-bootstrap';
import Loading from '../components/Loading';
import RoleGuard from '../components/RoleGuard';
import { api, getErrorText } from '../lib/api';
import { formatDate } from '../lib/format';
import type { CityStats } from '../lib/types';

export default function CityPage() {
  return (
    <RoleGuard roles={['city', 'system_admin']}>
      <CityContent />
    </RoleGuard>
  );
}

function CityContent() {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<CityStats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setStats(null);
    api
      .get<CityStats>(`/stats/city?days=${days}`)
      .then(setStats)
      .catch((e) => setError(getErrorText(e)));
  }, [days]);

  const cards: [keyof CityStats, string, string][] = [
    ['parkings', 'Парковок', 'primary'],
    ['total_spots', 'Парковочных мест', 'primary'],
    ['free_spots', 'Свободно', 'success'],
    ['booked_spots', 'Забронировано', 'warning'],
    ['occupied_spots', 'Занято', 'danger'],
    ['inactive_spots', 'Отключено', 'secondary'],
    ['bookings', 'Бронирований за период', 'info'],
    ['active_bookings', 'Активных бронирований', 'info'],
    ['violations', 'Нарушений за период', 'danger'],
  ];

  return (
    <Container className="py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">Парковки города</h1>
        <Form.Select style={{ width: 160 }} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[7, 30, 90, 365].map((d) => (
            <option key={d} value={d}>
              {d} дней
            </option>
          ))}
        </Form.Select>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {!stats && !error && <Loading />}

      {stats && (
        <>
          <p className="text-muted">
            Период: {formatDate(stats.period.date_from)} – {formatDate(stats.period.date_to)}
          </p>
          <Row className="g-3" xs={1} sm={2} md={3}>
            {cards.map(([key, label, color]) => (
              <Col key={key}>
                <Card className={`border-0 shadow-sm bg-${color} bg-opacity-10`}>
                  <Card.Body className="text-center">
                    <div className="display-6 fw-bold">{stats[key] as number}</div>
                    <div className="text-muted">{label}</div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        </>
      )}
    </Container>
  );
}
