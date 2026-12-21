'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, Modal, Row, Tab, Table, Tabs } from 'react-bootstrap';
import Loading from '../components/Loading';
import RoleGuard from '../components/RoleGuard';
import StatusBadge from '../components/StatusBadge';
import YandexMap from '../components/YandexMap';
import { api, getErrorText } from '../lib/api';
import { BOOKING_STATUS, formatDateTime, formatMoney, formatTime } from '../lib/format';
import type { Booking, Parking, Spot } from '../lib/types';

const DEFAULT_CENTER: [number, number] = [57.761023, 40.937144]; // Кострома
const REFRESH_MS = 15000;

type Message = { type: 'success' | 'danger'; text: string } | null;
type SpotModalState = { spot: Spot | null; point: [number, number] } | null;

export default function AdminPage() {
  return (
    <RoleGuard roles={['admin', 'owner', 'system_admin']}>
      <AdminContent />
    </RoleGuard>
  );
}

function AdminContent() {
  const [parkings, setParkings] = useState<Parking[] | null>(null);
  const [parkingId, setParkingId] = useState<number | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [message, setMessage] = useState<Message>(null);
  const [modal, setModal] = useState<SpotModalState>(null);

  const showError = (e: unknown) => setMessage({ type: 'danger', text: getErrorText(e) });

  useEffect(() => {
    api
      .get<Parking[]>('/admin/parkings')
      .then((list) => {
        setParkings(list);
        if (list.length > 0) setParkingId(list[0].id);
      })
      .catch(showError);
  }, []);

  const loadSpots = useCallback(async () => {
    if (!parkingId) return;
    try {
      setSpots(await api.get<Spot[]>(`/admin/spots?parking_id=${parkingId}`));
    } catch (e) {
      showError(e);
    }
  }, [parkingId]);

  useEffect(() => {
    loadSpots();
    const timer = setInterval(loadSpots, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadSpots]);

  const parking = parkings?.find((p) => p.id === parkingId) ?? null;

  const center = useMemo<[number, number]>(
    () => (parking ? [parking.lat, parking.lng] : DEFAULT_CENTER),
    [parking?.lat, parking?.lng]
  );

  // Действие с сообщением об успехе и обновлением мест
  const run = async (action: () => Promise<string>) => {
    setMessage(null);
    try {
      setMessage({ type: 'success', text: await action() });
    } catch (e) {
      showError(e);
    } finally {
      await loadSpots();
    }
  };

  const toggle = (spot: Spot) => {
    if (spot.status === 'inactive') {
      run(async () => {
        await api.put(`/admin/spots/${spot.id}/status`, { status: 'free' });
        return `Место ${spot.spot_number} включено`;
      });
      return;
    }

    const reason = window.prompt(`Причина отключения места ${spot.spot_number}`, 'Ремонт');
    if (reason === null) return;

    run(async () => {
      await api.put(`/admin/spots/${spot.id}/status`, { status: 'inactive', inactive_reason: reason });
      return `Место ${spot.spot_number} отключено`;
    });
  };

  const remove = (spot: Spot) => {
    if (!window.confirm(`Удалить место ${spot.spot_number}?`)) return;
    run(async () => (await api.del<{ message: string }>(`/admin/spots/${spot.id}`)).message);
  };

  if (!parkings) return <Loading />;

  if (parkings.length === 0) {
    return (
      <Container className="py-4">
        <Alert variant="info">
          Вы не назначены ни на одну парковку. Обратитесь к системному администратору.
        </Alert>
      </Container>
    );
  }

  return (
    <Container className="py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
        <h1 className="h3 mb-0">Управление парковкой</h1>
        {parkings.length > 1 && (
          <Form.Select
            style={{ maxWidth: 360 }}
            value={parkingId ?? ''}
            onChange={(e) => setParkingId(Number(e.target.value))}
          >
            {parkings.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Form.Select>
        )}
      </div>

      {message && (
        <Alert variant={message.type} dismissible onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Tabs defaultActiveKey="spots" className="mb-3" mountOnEnter>
        <Tab eventKey="spots" title="Места">
          <Row className="g-4">
            <Col lg={7}>
              <Card className="shadow-sm border-0">
                <Card.Body>
                  <p className="small text-muted mb-2">
                    Клик по пустому месту карты — добавить место, по месту — изменить
                  </p>
                  <YandexMap
                    spots={spots}
                    center={center}
                    selectedId={modal?.spot?.id}
                    point={modal && !modal.spot ? modal.point : null}
                    isSelectable={() => true}
                    onSelect={(spot) => setModal({ spot, point: [spot.lat, spot.lng] })}
                    onMapClick={(point) => setModal({ spot: null, point })}
                  />
                </Card.Body>
              </Card>
            </Col>

            <Col lg={5}>
              <Card className="shadow-sm border-0">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <h2 className="h6 mb-0">Места ({spots.length})</h2>
                    <Button size="sm" variant="success" onClick={() => setModal({ spot: null, point: center })}>
                      + Добавить
                    </Button>
                  </div>
                  <Table responsive hover size="sm" className="align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Место</th>
                        <th>Цена</th>
                        <th>Статус</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {spots.map((spot) => (
                        <tr key={spot.id}>
                          <td>
                            <strong>{spot.spot_number}</strong>
                            <div className="small text-muted">
                              {spot.width}×{spot.height} м
                            </div>
                          </td>
                          <td>{formatMoney(spot.price_per_hour)}</td>
                          <td>
                            <StatusBadge status={spot.status} />
                            {spot.inactive_reason && (
                              <div className="small text-muted">{spot.inactive_reason}</div>
                            )}
                          </td>
                          <td className="text-end text-nowrap">
                            <Button
                              size="sm"
                              variant="outline-primary"
                              className="me-1"
                              title="Изменить"
                              onClick={() => setModal({ spot, point: [spot.lat, spot.lng] })}
                            >
                              ✏️
                            </Button>
                            <Button
                              size="sm"
                              variant={spot.status === 'inactive' ? 'outline-success' : 'outline-secondary'}
                              className="me-1"
                              title={spot.status === 'inactive' ? 'Включить' : 'Отключить'}
                              onClick={() => toggle(spot)}
                            >
                              {spot.status === 'inactive' ? '▶' : '⏸'}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline-danger"
                              title="Удалить"
                              onClick={() => remove(spot)}
                            >
                              🗑
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        <Tab eventKey="bookings" title="Бронирования">
          {parkingId && <BookingsTab parkingId={parkingId} />}
        </Tab>
      </Tabs>

      {modal && parkingId && (
        <SpotModal
          key={modal.spot?.id ?? `new-${modal.point.join(',')}`}
          parkingId={parkingId}
          spot={modal.spot}
          point={modal.point}
          onClose={() => setModal(null)}
          onSaved={(text) => {
            setModal(null);
            setMessage({ type: 'success', text });
            loadSpots();
          }}
        />
      )}
    </Container>
  );
}

// ============================================================
// Добавление и изменение места
// ============================================================

interface SpotModalProps {
  parkingId: number;
  spot: Spot | null;
  point: [number, number];
  onClose: () => void;
  onSaved: (text: string) => void;
}

const NUMBER_FIELDS = ['lat', 'lng', 'width', 'height', 'price_per_hour'] as const;

function SpotModal({ parkingId, spot, point, onClose, onSaved }: SpotModalProps) {
  // Числа храним строками, чтобы пустое поле не превращалось в NaN
  const [form, setForm] = useState({
    spot_number: spot?.spot_number ?? '',
    zone: spot?.zone ?? '',
    lat: (spot?.lat ?? point[0]).toFixed(6),
    lng: (spot?.lng ?? point[1]).toFixed(6),
    width: String(spot?.width ?? 4.5),
    height: String(spot?.height ?? 2.5),
    price_per_hour: String(spot?.price_per_hour ?? 150),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const input = (name: keyof typeof form, label: string, numeric = false) => (
    <Form.Group as={Col} xs={6} className="mb-3">
      <Form.Label className="small mb-1">{label}</Form.Label>
      <Form.Control
        type={numeric ? 'number' : 'text'}
        step="any"
        value={form[name]}
        onChange={(e) => setForm({ ...form, [name]: e.target.value })}
        required={name !== 'zone'}
      />
    </Form.Group>
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (NUMBER_FIELDS.some((f) => form[f].trim() === '' || Number.isNaN(Number(form[f])))) {
      setError('Проверьте числовые поля');
      return;
    }

    const body = {
      spot_number: form.spot_number.trim(),
      zone: form.zone.trim() || null,
      lat: Number(form.lat),
      lng: Number(form.lng),
      width: Number(form.width),
      height: Number(form.height),
      price_per_hour: Number(form.price_per_hour),
    };

    setBusy(true);
    setError('');
    try {
      if (spot) {
        await api.put(`/admin/spots/${spot.id}`, body);
        onSaved(`Место ${body.spot_number.toUpperCase()} изменено`);
      } else {
        await api.post('/admin/spots', { ...body, parking_id: parkingId });
        onSaved(`Место ${body.spot_number.toUpperCase()} добавлено`);
      }
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal show onHide={onClose} centered>
      <Form onSubmit={submit}>
        <Modal.Header closeButton>
          <Modal.Title className="h5">{spot ? `Место ${spot.spot_number}` : 'Новое место'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Row>
            {input('spot_number', 'Номер места')}
            {input('zone', 'Зона')}
            {input('lat', 'Широта', true)}
            {input('lng', 'Долгота', true)}
            {input('width', 'Ширина, м', true)}
            {input('height', 'Длина, м', true)}
            {input('price_per_hour', 'Цена, ₽/ч', true)}
          </Row>
          {spot && (
            <p className="small text-muted mb-0">
              Новая цена не меняет стоимость уже оформленных бронирований
            </p>
          )}
          {error && (
            <Alert variant="danger" className="mt-3 mb-0">
              {error}
            </Alert>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" variant="success" disabled={busy}>
            Сохранить
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

// ============================================================
// Бронирования парковки
// ============================================================

function BookingsTab({ parkingId }: { parkingId: number }) {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const query = `parking_id=${parkingId}${status ? `&booking_status=${status}` : ''}`;
    api
      .get<Booking[]>(`/admin/bookings?${query}`)
      .then(setBookings)
      .catch((e) => setError(getErrorText(e)));
  }, [parkingId, status]);

  if (error) return <Alert variant="danger">{error}</Alert>;
  if (!bookings) return <Loading />;

  return (
    <Card className="shadow-sm border-0">
      <Card.Body>
        <Form.Select className="mb-3" style={{ maxWidth: 260 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Все статусы</option>
          {Object.entries(BOOKING_STATUS).map(([key, config]) => (
            <option key={key} value={key}>
              {config.label}
            </option>
          ))}
        </Form.Select>

        {bookings.length === 0 ? (
          <p className="text-muted mb-0">Бронирований нет</p>
        ) : (
          <Table responsive hover size="sm" className="align-middle mb-0">
            <thead>
              <tr>
                <th>№</th>
                <th>Место</th>
                <th>Автомобиль</th>
                <th>Время</th>
                <th>Въезд / выезд</th>
                <th>Сумма</th>
                <th>Статус</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td>{b.id}</td>
                  <td>{b.spot_number}</td>
                  <td>{b.vehicle_number}</td>
                  <td>
                    {formatDateTime(b.start_time)} – {formatTime(b.end_time)}
                  </td>
                  <td className="small">
                    {b.entered_at ? formatTime(b.entered_at) : '—'} / {b.exited_at ? formatTime(b.exited_at) : '—'}
                  </td>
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
  );
}
