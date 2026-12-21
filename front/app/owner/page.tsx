'use client';
import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, ProgressBar, Row, Tab, Table, Tabs } from 'react-bootstrap';
import Loading from '../components/Loading';
import RoleGuard from '../components/RoleGuard';
import { useAuth } from '../context/AuthContext';
import { api, getErrorText } from '../lib/api';
import { VIOLATION_ACTIONS, formatDate, formatMoney } from '../lib/format';
import type { OccupancyStats, Parking, RevenueStats, SummaryStats, ViolationStats } from '../lib/types';

const PERIODS = [7, 30, 90];

interface Stats {
  summary: SummaryStats;
  occupancy: OccupancyStats;
  violations: ViolationStats;
  revenue: RevenueStats | null;
}

export default function OwnerPage() {
  return (
    <RoleGuard roles={['owner', 'admin', 'system_admin']}>
      <OwnerContent />
    </RoleGuard>
  );
}

function OwnerContent() {
  const { user } = useAuth();
  const canSeeMoney = user!.role !== 'admin';

  const [parkings, setParkings] = useState<Parking[]>([]);
  const [parkingId, setParkingId] = useState('');
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<Parking[]>('/admin/parkings').then(setParkings).catch(() => setParkings([]));
  }, []);

  const query = `days=${days}${parkingId ? `&parking_id=${parkingId}` : ''}`;

  useEffect(() => {
    setStats(null);
    setError('');

    Promise.all([
      api.get<SummaryStats>(`/stats/summary?${query}`),
      api.get<OccupancyStats>(`/stats/occupancy?${query}`),
      api.get<ViolationStats>(`/stats/violations?${query}`),
      canSeeMoney ? api.get<RevenueStats>(`/stats/revenue?${query}`) : Promise.resolve(null),
    ])
      .then(([summary, occupancy, violations, revenue]) => setStats({ summary, occupancy, violations, revenue }))
      .catch((e) => setError(getErrorText(e)));
  }, [query, canSeeMoney]);

  // Ссылка на CSV: тот же адрес, cookie передаётся автоматически
  const exportButton = (report: string) => (
    <Button as="a" href={`/api/stats/export?report=${report}&${query}`} variant="outline-success" size="sm">
      ⬇ Скачать CSV
    </Button>
  );

  return (
    <Container className="py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">Статистика</h1>
        <div className="d-flex gap-2">
          {parkings.length > 1 && (
            <Form.Select value={parkingId} onChange={(e) => setParkingId(e.target.value)}>
              <option value="">Все парковки</option>
              {parkings.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Form.Select>
          )}
          <Form.Select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ width: 160 }}>
            {PERIODS.map((d) => (
              <option key={d} value={d}>
                {d} дней
              </option>
            ))}
          </Form.Select>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {!stats && !error && <Loading />}

      {stats && (
        <>
          <SummaryCards summary={stats.summary} />

          <Tabs defaultActiveKey="occupancy" className="mb-3">
            <Tab eventKey="occupancy" title="Загруженность">
              <OccupancyTab stats={stats.occupancy} exportButton={exportButton('occupancy')} />
            </Tab>
            {stats.revenue && (
              <Tab eventKey="revenue" title="Выручка">
                <RevenueTab stats={stats.revenue} exportButton={exportButton('revenue')} />
              </Tab>
            )}
            <Tab eventKey="violations" title="Нарушения">
              <ViolationsTab stats={stats.violations} exportButton={exportButton('violations')} />
            </Tab>
          </Tabs>
        </>
      )}
    </Container>
  );
}

// ============================================================
// Карточки и вкладки
// ============================================================

function StatCard({ value, label, color = 'light' }: { value: string | number; label: string; color?: string }) {
  return (
    <Card className={`border-0 shadow-sm h-100 bg-${color} bg-opacity-10`}>
      <Card.Body className="text-center">
        <div className="h4 mb-0 fw-bold">{value}</div>
        <div className="small text-muted">{label}</div>
      </Card.Body>
    </Card>
  );
}

function SummaryCards({ summary: s }: { summary: SummaryStats }) {
  const cards: [string | number, string, string][] = [
    [s.total_spots, 'Всего мест', 'primary'],
    [s.free_spots, 'Свободно', 'success'],
    [s.booked_spots, 'Забронировано', 'warning'],
    [s.occupied_spots, 'Занято', 'danger'],
    [s.inactive_spots, 'Отключено', 'secondary'],
    [s.bookings, `Броней за ${s.period.days} дн.`, 'info'],
    [s.open_violations, 'Открытых нарушений', 'danger'],
  ];

  if (s.net_revenue !== null) cards.push([formatMoney(s.net_revenue), 'Выручка за период', 'success']);

  return (
    <Row className="g-3 mb-4" xs={2} md={4}>
      {cards.map(([value, label, color]) => (
        <Col key={label}>
          <StatCard value={value} label={label} color={color} />
        </Col>
      ))}
    </Row>
  );
}

function OccupancyTab({ stats, exportButton }: { stats: OccupancyStats; exportButton: React.ReactNode }) {
  const maxHour = Math.max(...stats.hours.map((h) => h.average_occupied_spots), 0.01);

  return (
    <Row className="g-4">
      <Col lg={6}>
        <Card className="shadow-sm border-0 h-100">
          <Card.Body>
            <h2 className="h6">По часам суток</h2>
            <p className="small text-muted">
              Пиковый час: {stats.peak_hour !== null ? `${stats.peak_hour}:00` : 'нет данных'} · активных мест:{' '}
              {stats.active_spots}
            </p>
            <div className="d-flex align-items-end gap-1" style={{ height: 160 }}>
              {stats.hours.map((h) => (
                <div
                  key={h.hour}
                  title={`${h.hour}:00 — в среднем ${h.average_occupied_spots} мест (${h.occupancy_percent}%)`}
                  className={h.hour === stats.peak_hour ? 'bg-danger' : 'bg-success'}
                  style={{ flex: 1, height: `${(h.average_occupied_spots / maxHour) * 100}%`, minHeight: 2, borderRadius: 2 }}
                />
              ))}
            </div>
            <div className="d-flex justify-content-between small text-muted mt-1">
              <span>0:00</span>
              <span>12:00</span>
              <span>23:00</span>
            </div>
          </Card.Body>
        </Card>
      </Col>

      <Col lg={6}>
        <Card className="shadow-sm border-0">
          <Card.Body>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h2 className="h6 mb-0">По дням</h2>
              {exportButton}
            </div>
            <Table size="sm" className="align-middle mb-0">
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Броней</th>
                  <th>Часов</th>
                  <th style={{ width: '40%' }}>Загрузка</th>
                </tr>
              </thead>
              <tbody>
                {[...stats.days].reverse().map((d) => (
                  <tr key={d.day}>
                    <td>{formatDate(d.day)}</td>
                    <td>{d.bookings}</td>
                    <td>{d.occupied_hours}</td>
                    <td>
                      <ProgressBar now={d.occupancy_percent} label={`${d.occupancy_percent}%`} variant="success" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      </Col>
    </Row>
  );
}

function RevenueTab({ stats: r, exportButton }: { stats: RevenueStats; exportButton: React.ReactNode }) {
  const cards: [string, string][] = [
    [formatMoney(r.gross), 'Поступления'],
    [formatMoney(r.refunds), 'Возвраты'],
    [formatMoney(r.net), 'Выручка'],
    [formatMoney(r.average_check), 'Средний чек'],
    [formatMoney(r.revenue_per_spot), 'Доход на место'],
    [formatMoney(r.commission), `Комиссия ${r.commission_percent}%`],
    [formatMoney(r.owner_income), 'Доход владельца'],
    [String(r.payments_count), 'Оплат'],
  ];

  return (
    <>
      <Row className="g-3 mb-4" xs={2} md={4}>
        {cards.map(([value, label]) => (
          <Col key={label}>
            <StatCard value={value} label={label} />
          </Col>
        ))}
      </Row>

      <Card className="shadow-sm border-0">
        <Card.Body>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <h2 className="h6 mb-0">По дням</h2>
            {exportButton}
          </div>
          <Table size="sm" className="mb-0">
            <thead>
              <tr>
                <th>Дата</th>
                <th>Оплат</th>
                <th>Поступления</th>
                <th>Возвраты</th>
                <th>Итого</th>
              </tr>
            </thead>
            <tbody>
              {[...r.days]
                .reverse()
                .filter((d) => d.payments > 0 || d.refunds > 0)
                .map((d) => (
                  <tr key={d.day}>
                    <td>{formatDate(d.day)}</td>
                    <td>{d.payments}</td>
                    <td>{formatMoney(d.gross)}</td>
                    <td>{formatMoney(d.refunds)}</td>
                    <td className="fw-semibold">{formatMoney(d.net)}</td>
                  </tr>
                ))}
            </tbody>
          </Table>
        </Card.Body>
      </Card>
    </>
  );
}

function ViolationsTab({ stats: v, exportButton }: { stats: ViolationStats; exportButton: React.ReactNode }) {
  return (
    <Row className="g-4">
      <Col md={4}>
        <Card className="shadow-sm border-0 h-100">
          <Card.Body>
            <h2 className="h6">Итого</h2>
            <div>Всего: {v.total}</div>
            <div>На рассмотрении: {v.open}</div>
            <div className="mb-3">Обработано: {v.resolved}</div>
            <h2 className="h6">Принятые меры</h2>
            {Object.keys(v.by_action).length === 0 && <div className="text-muted small">Нет</div>}
            {Object.entries(v.by_action).map(([action, count]) => (
              <div key={action}>
                {VIOLATION_ACTIONS[action] ?? action}: {count}
              </div>
            ))}
          </Card.Body>
        </Card>
      </Col>

      <Col md={4}>
        <Card className="shadow-sm border-0 h-100">
          <Card.Body>
            <h2 className="h6">Проблемные места</h2>
            {v.top_spots.length === 0 && <div className="text-muted small">Нет</div>}
            {v.top_spots.map((s) => (
              <div key={s.spot_id}>
                {s.spot_number}: {s.count}
              </div>
            ))}
          </Card.Body>
        </Card>
      </Col>

      <Col md={4}>
        <Card className="shadow-sm border-0 h-100">
          <Card.Body>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h2 className="h6 mb-0">По дням</h2>
              {exportButton}
            </div>
            {[...v.days]
              .reverse()
              .filter((d) => d.count > 0)
              .map((d) => (
                <div key={d.day}>
                  {formatDate(d.day)}: {d.count}
                </div>
              ))}
          </Card.Body>
        </Card>
      </Col>
    </Row>
  );
}
