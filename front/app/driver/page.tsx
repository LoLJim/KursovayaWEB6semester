'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, InputGroup, Modal, Row } from 'react-bootstrap';
import RoleGuard from '../components/RoleGuard';
import StatusBadge from '../components/StatusBadge';
import YandexMap from '../components/YandexMap';
import { useAuth } from '../context/AuthContext';
import { api, getErrorText } from '../lib/api';
import {
  SPOT_STATUS,
  formatCountdown,
  formatDateTime,
  formatDuration,
  formatMoney,
  formatTime,
  toLocalInput,
} from '../lib/format';
import type { Booking, BusyInterval, Parking, Spot } from '../lib/types';
import { useNow } from '../lib/useNow';

const DEFAULT_CENTER: [number, number] = [57.761023, 40.937144]; // Кострома
const DURATIONS = [30, 60, 90, 120, 180, 240, 480, 720, 1440];
const REFRESH_MS = 15000;
const ENTRY_WINDOW_MS = 15 * 60 * 1000; // въезд за 15 минут до и 15 минут после начала

type Message = { type: 'success' | 'danger' | 'info'; text: string } | null;

export default function DriverPage() {
  return (
    <RoleGuard roles={['driver']}>
      <DriverContent />
    </RoleGuard>
  );
}

function DriverContent() {
  const { user } = useAuth();
  const now = useNow();

  const [parkings, setParkings] = useState<Parking[]>([]);
  const [parkingId, setParkingId] = useState<number | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [selected, setSelected] = useState<Spot | null>(null);
  const [schedule, setSchedule] = useState<BusyInterval[]>([]);
  const [active, setActive] = useState<Booking | null>(null);

  const [startAt, setStartAt] = useState(() => toLocalInput(new Date()));
  const [duration, setDuration] = useState(60);
  const [plate, setPlate] = useState(user?.vehicle_number ?? '');

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [showReport, setShowReport] = useState(false);

  const showError = (e: unknown) => setMessage({ type: 'danger', text: getErrorText(e) });

  // ---------- Загрузка данных ----------

  useEffect(() => {
    api
      .get<Parking[]>('/parkings')
      .then((list) => {
        setParkings(list);
        if (list.length > 0) setParkingId(list[0].id);
      })
      .catch(showError);
  }, []);

  const loadSpots = useCallback(async () => {
    if (!parkingId) return;
    try {
      const list = await api.get<Spot[]>(`/spots?parking_id=${parkingId}`);
      setSpots(list);
      // Обновляем данные выбранного места
      setSelected((prev) => (prev ? list.find((s) => s.id === prev.id) ?? null : null));
    } catch (e) {
      showError(e);
    }
  }, [parkingId]);

  const loadActive = useCallback(async () => {
    try {
      setActive(await api.get<Booking | null>('/bookings/my/active'));
    } catch (e) {
      showError(e);
    }
  }, []);

  // Первая загрузка и обновление каждые 15 секунд
  useEffect(() => {
    loadSpots();
    loadActive();
    const timer = setInterval(() => {
      loadSpots();
      loadActive();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadSpots, loadActive]);

  // Занятые интервалы выбранного места
  useEffect(() => {
    if (!selected) {
      setSchedule([]);
      return;
    }
    api
      .get<BusyInterval[]>(`/spots/${selected.id}/schedule`)
      .then(setSchedule)
      .catch(() => setSchedule([]));
  }, [selected?.id]);

  const parking = parkings.find((p) => p.id === parkingId) ?? null;

  const center = useMemo<[number, number]>(
    () => (parking ? [parking.lat, parking.lng] : DEFAULT_CENTER),
    [parking?.lat, parking?.lng]
  );

  const estimated = selected ? (selected.price_per_hour * duration) / 60 : 0;

  // ---------- Действия ----------

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      showError(e);
      await loadActive();
    } finally {
      setBusy(false);
      await loadSpots();
    }
  };

  const book = () =>
    run(async () => {
      const booking = await api.post<Booking>('/bookings', {
        spot_id: selected!.id,
        start_time: new Date(startAt).toISOString(),
        duration_minutes: duration,
        vehicle_number: plate.trim() || null,
      });
      setActive(booking);
      setSelected(null);
      setMessage({ type: 'info', text: `Место ${booking.spot_number} забронировано. Оплатите в течение 5 минут` });
    });

  const pay = (fail = false) =>
    run(async () => {
      const booking = await api.post<Booking>(
        `/bookings/${active!.id}/pay${fail ? '?fail_payment=true' : ''}`
      );
      setActive(booking);
      setMessage({ type: 'success', text: 'Оплата прошла. Бронирование подтверждено' });
    });

  const cancel = () => {
    if (!window.confirm('Отменить бронирование?')) return;
    run(async () => {
      const result = await api.post<{ message: string }>(`/bookings/${active!.id}/cancel`);
      setActive(null);
      setMessage({ type: 'success', text: result.message });
    });
  };

  const enter = () =>
    run(async () => {
      setActive(await api.post<Booking>(`/bookings/${active!.id}/enter`));
      setMessage({ type: 'success', text: 'Въезд подтверждён. Хорошей стоянки!' });
    });

  const leave = () =>
    run(async () => {
      await api.post(`/bookings/${active!.id}/exit`);
      setActive(null);
      setMessage({ type: 'success', text: 'Парковка завершена. Спасибо!' });
    });

  // ---------- Разметка ----------

  return (
    <Container className="py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
        <h1 className="h3 mb-0">Парковка</h1>
        {parkings.length > 1 && (
          <Form.Select
            style={{ maxWidth: 360 }}
            value={parkingId ?? ''}
            onChange={(e) => {
              setParkingId(Number(e.target.value));
              setSelected(null);
            }}
          >
            {parkings.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — свободно {p.free_spots} из {p.total_spots}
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

      <Row className="g-4">
        <Col lg={8}>
          <Card className="shadow-sm border-0">
            <Card.Body>
              {parking && (
                <div className="mb-2">
                  <strong>{parking.name}</strong> <span className="text-muted">· {parking.address}</span>
                </div>
              )}
              <YandexMap
                spots={spots}
                center={center}
                selectedId={selected?.id}
                onSelect={(spot) => {
                  setSelected(spot);
                  setMessage(null);
                }}
              />
              <Legend />
            </Card.Body>
          </Card>
        </Col>

        <Col lg={4} className="d-flex flex-column gap-4">
          {active && (
            <ActiveBooking
              booking={active}
              now={now}
              busy={busy}
              onPay={() => pay()}
              onPayFail={() => pay(true)}
              onCancel={cancel}
              onEnter={enter}
              onExit={leave}
            />
          )}

          {selected ? (
            <Card className="shadow-sm border-0">
              <Card.Body>
                <div className="d-flex justify-content-between align-items-start mb-2">
                  <h2 className="h5 mb-0">Место {selected.spot_number}</h2>
                  <StatusBadge status={selected.status} />
                </div>
                <div className="small text-muted mb-3">
                  Зона {selected.zone ?? '—'} · {selected.width}×{selected.height} м ·{' '}
                  {formatMoney(selected.price_per_hour)}/ч
                </div>

                {schedule.length > 0 && (
                  <div className="small mb-3">
                    <div className="fw-semibold">Уже занято:</div>
                    {schedule.map((interval, i) => (
                      <div key={i}>
                        {formatDateTime(interval.start_time)} – {formatTime(interval.end_time)}
                      </div>
                    ))}
                  </div>
                )}

                {active ? (
                  <Alert variant="secondary" className="small py-2">
                    У вас уже есть активное бронирование. Новое можно оформить после его завершения
                  </Alert>
                ) : (
                  <Form
                    onSubmit={(e) => {
                      e.preventDefault();
                      book();
                    }}
                  >
                    <Form.Group className="mb-2">
                      <Form.Label className="small mb-1">Начало</Form.Label>
                      <InputGroup>
                        <Form.Control
                          type="datetime-local"
                          value={startAt}
                          onChange={(e) => setStartAt(e.target.value)}
                          required
                        />
                        <Button variant="outline-secondary" onClick={() => setStartAt(toLocalInput(new Date()))}>
                          Сейчас
                        </Button>
                      </InputGroup>
                    </Form.Group>

                    <Form.Group className="mb-2">
                      <Form.Label className="small mb-1">Продолжительность</Form.Label>
                      <Form.Select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                        {DURATIONS.map((d) => (
                          <option key={d} value={d}>
                            {formatDuration(d)}
                          </option>
                        ))}
                      </Form.Select>
                    </Form.Group>

                    <Form.Group className="mb-3">
                      <Form.Label className="small mb-1">Номер автомобиля</Form.Label>
                      <Form.Control
                        placeholder="А123ВС44"
                        value={plate}
                        onChange={(e) => setPlate(e.target.value.toUpperCase())}
                        required
                      />
                    </Form.Group>

                    <div className="d-flex justify-content-between mb-3">
                      <span>Итого</span>
                      <strong>{formatMoney(estimated)}</strong>
                    </div>

                    <Button type="submit" variant="success" className="w-100" disabled={busy}>
                      {busy ? 'Бронирование...' : 'Забронировать'}
                    </Button>
                  </Form>
                )}

                <Button variant="link" className="text-danger small p-0 mt-3" onClick={() => setShowReport(true)}>
                  Сообщить о нарушении на этом месте
                </Button>
              </Card.Body>
            </Card>
          ) : (
            !active && (
              <Card body className="shadow-sm border-0 text-muted">
                Выберите место на карте. Занятое сейчас место можно забронировать на другое время.
              </Card>
            )
          )}
        </Col>
      </Row>

      <ReportModal
        spot={selected}
        show={showReport}
        onClose={() => setShowReport(false)}
        onDone={() => {
          setShowReport(false);
          setMessage({ type: 'success', text: 'Сообщение отправлено администратору парковки' });
        }}
      />
    </Container>
  );
}

// ============================================================
// Текущее бронирование
// ============================================================

interface ActiveBookingProps {
  booking: Booking;
  now: number;
  busy: boolean;
  onPay: () => void;
  onPayFail: () => void;
  onCancel: () => void;
  onEnter: () => void;
  onExit: () => void;
}

function ActiveBooking({ booking, now, busy, onPay, onPayFail, onCancel, onEnter, onExit }: ActiveBookingProps) {
  const start = new Date(booking.start_time).getTime();
  const end = new Date(booking.end_time).getTime();
  const entryFrom = start - ENTRY_WINDOW_MS;
  const secondsToPay = booking.payment_expires_at
    ? Math.max(0, Math.floor((new Date(booking.payment_expires_at).getTime() - now) / 1000))
    : 0;

  return (
    <Card className="shadow-sm border-0 border-start border-4 border-primary">
      <Card.Body>
        <div className="d-flex justify-content-between align-items-start mb-2">
          <h2 className="h5 mb-0">Бронирование №{booking.id}</h2>
          <StatusBadge kind="booking" status={booking.status} />
        </div>

        <div className="small mb-3">
          <div>
            Место <strong>{booking.spot_number}</strong>, {booking.parking_name}
          </div>
          <div>
            Автомобиль <strong>{booking.vehicle_number}</strong>
          </div>
          <div>
            {formatDateTime(booking.start_time)} – {formatTime(booking.end_time)}
          </div>
          <div>
            Стоимость <strong>{formatMoney(booking.total_amount)}</strong>
          </div>
        </div>

        {booking.status === 'pending_payment' && (
          <>
            <Alert variant="warning" className="py-2 small">
              Оплатите в течение <strong className="countdown">{formatCountdown(secondsToPay)}</strong>, иначе бронь
              будет отменена
            </Alert>
            <div className="d-grid gap-2">
              <Button variant="success" disabled={busy || secondsToPay === 0} onClick={onPay}>
                Оплатить {formatMoney(booking.total_amount)}
              </Button>
              <Button variant="outline-secondary" size="sm" disabled={busy} onClick={onPayFail}>
                Имитировать отказ банка
              </Button>
              <Button variant="outline-danger" size="sm" disabled={busy} onClick={onCancel}>
                Отменить
              </Button>
            </div>
          </>
        )}

        {booking.status === 'confirmed' && (
          <>
            {now < entryFrom ? (
              <Alert variant="info" className="py-2 small">
                Въезд будет доступен с {formatTime(entryFrom)}
              </Alert>
            ) : (
              <Alert variant="success" className="py-2 small">
                Можно въезжать до {formatTime(start + ENTRY_WINDOW_MS)}
              </Alert>
            )}
            <p className="small text-muted">
              {start - now > 60 * 60 * 1000
                ? 'При отмене сейчас деньги вернутся полностью'
                : 'До начала меньше часа — при отмене деньги не возвращаются'}
            </p>
            <div className="d-grid gap-2">
              <Button disabled={busy || now < entryFrom} onClick={onEnter}>
                🚗 Въехать
              </Button>
              <Button variant="outline-danger" size="sm" disabled={busy} onClick={onCancel}>
                Отменить бронь
              </Button>
            </div>
          </>
        )}

        {booking.status === 'parked' && (
          <>
            <p className="small">На парковке с {booking.entered_at ? formatTime(booking.entered_at) : '—'}</p>
            {now > end && (
              <Alert variant="danger" className="py-2 small">
                Время брони истекло — освободите место
              </Alert>
            )}
            <div className="d-grid">
              <Button variant="secondary" disabled={busy} onClick={onExit}>
                🏁 Выехать
              </Button>
            </div>
          </>
        )}
      </Card.Body>
    </Card>
  );
}

// ============================================================
// Легенда и сообщение о нарушении
// ============================================================

function Legend() {
  return (
    <div className="d-flex flex-wrap gap-3 small mt-2">
      {Object.entries(SPOT_STATUS).map(([key, config]) => (
        <span key={key}>
          <span className="legend-dot" style={{ background: config.color }} />
          {config.label}
        </span>
      ))}
    </div>
  );
}

function ReportModal({
  spot,
  show,
  onClose,
  onDone,
}: {
  spot: Spot | null;
  show: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [description, setDescription] = useState('');
  const [plate, setPlate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spot) return;

    setBusy(true);
    setError('');
    try {
      await api.post('/violations', {
        spot_id: spot.id,
        description,
        detected_plate: plate.trim() || null,
      });
      setDescription('');
      setPlate('');
      onDone();
    } catch (err) {
      setError(getErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal show={show} onHide={onClose} centered>
      <Form onSubmit={submit}>
        <Modal.Header closeButton>
          <Modal.Title className="h5">Нарушение на месте {spot?.spot_number}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group className="mb-3">
            <Form.Label>Что случилось</Form.Label>
            <Form.Control
              as="textarea"
              rows={3}
              placeholder="Например: на моём месте стоит чужой автомобиль"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </Form.Group>
          <Form.Group>
            <Form.Label>Номер автомобиля-нарушителя (если видно)</Form.Label>
            <Form.Control
              placeholder="А123ВС44"
              value={plate}
              onChange={(e) => setPlate(e.target.value.toUpperCase())}
            />
          </Form.Group>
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
          <Button type="submit" variant="danger" disabled={busy}>
            Отправить
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
