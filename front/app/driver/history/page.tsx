'use client';
import { useEffect, useState } from 'react';
import { Alert, Card, Container, Table } from 'react-bootstrap';
import Loading from '../../components/Loading';
import RoleGuard from '../../components/RoleGuard';
import StatusBadge from '../../components/StatusBadge';
import { api, getErrorText } from '../../lib/api';
import { VIOLATION_ACTIONS, formatDateTime, formatMoney, formatTime } from '../../lib/format';
import type { Booking, Violation } from '../../lib/types';

export default function HistoryPage() {
  return (
    <RoleGuard roles={['driver']}>
      <HistoryContent />
    </RoleGuard>
  );
}

function HistoryContent() {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [reports, setReports] = useState<Violation[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get<Booking[]>('/bookings/my'), api.get<Violation[]>('/violations/my')])
      .then(([b, v]) => {
        setBookings(b);
        setReports(v);
      })
      .catch((e) => setError(getErrorText(e)));
  }, []);

  if (error) return <Container className="py-4"><Alert variant="danger">{error}</Alert></Container>;
  if (!bookings) return <Loading />;

  return (
    <Container className="py-4">
      <h1 className="h3 mb-3">Мои бронирования</h1>

      <Card className="shadow-sm border-0 mb-4">
        <Card.Body>
          {bookings.length === 0 ? (
            <p className="text-muted mb-0">Бронирований пока нет</p>
          ) : (
            <Table responsive hover className="mb-0 align-middle">
              <thead>
                <tr>
                  <th>№</th>
                  <th>Место</th>
                  <th>Время</th>
                  <th>Автомобиль</th>
                  <th>Сумма</th>
                  <th>Статус</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td>{b.id}</td>
                    <td>
                      {b.spot_number}
                      <div className="small text-muted">{b.parking_name}</div>
                    </td>
                    <td>
                      {formatDateTime(b.start_time)} – {formatTime(b.end_time)}
                    </td>
                    <td>{b.vehicle_number}</td>
                    <td>{formatMoney(b.total_amount)}</td>
                    <td>
                      <StatusBadge kind="booking" status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card.Body>
      </Card>

      <h2 className="h5 mb-3">Мои сообщения о нарушениях</h2>
      <Card className="shadow-sm border-0">
        <Card.Body>
          {reports.length === 0 ? (
            <p className="text-muted mb-0">Сообщений нет</p>
          ) : (
            <Table responsive className="mb-0">
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Место</th>
                  <th>Описание</th>
                  <th>Результат</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((v) => (
                  <tr key={v.id}>
                    <td>{v.timestamp ? formatDateTime(v.timestamp) : '—'}</td>
                    <td>{v.spot_number}</td>
                    <td>{v.description}</td>
                    <td>
                      {v.resolved
                        ? VIOLATION_ACTIONS[v.guard_action ?? ''] ?? 'Обработано'
                        : 'На рассмотрении'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card.Body>
      </Card>
    </Container>
  );
}
