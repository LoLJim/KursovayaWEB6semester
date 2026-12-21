'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, ButtonGroup, Card, Container, Form, Modal, Table } from 'react-bootstrap';
import Loading from '../components/Loading';
import RoleGuard from '../components/RoleGuard';
import { api, getErrorText } from '../lib/api';
import { SPOT_STATUS, VIOLATION_ACTIONS, formatDateTime } from '../lib/format';
import type { CheckResult, RecognitionTask, Spot, Violation } from '../lib/types';


const REFRESH_MS = 15000;

type Message = { type: 'success' | 'danger' | 'warning'; text: string } | null;

export default function GuardPage() {
  return (
    <RoleGuard roles={['guard', 'admin', 'owner', 'system_admin']}>
      <GuardContent />
    </RoleGuard>
  );
}

function GuardContent() {
  const [violations, setViolations] = useState<Violation[] | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [message, setMessage] = useState<Message>(null);
  const [resolving, setResolving] = useState<Violation | null>(null);
  const [formMode, setFormMode] = useState<'check' | 'create' | null>(null);

  const load = useCallback(async () => {
    try {
      setViolations(await api.get<Violation[]>(`/guard/violations${onlyOpen ? '?resolved=false' : ''}`));
    } catch (e) {
      setMessage({ type: 'danger', text: getErrorText(e) });
    }
  }, [onlyOpen]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    api.get<Spot[]>('/guard/spots').then(setSpots).catch(() => setSpots([]));
  }, []);

  const done = (msg: Message) => {
    setResolving(null);
    setFormMode(null);
    setMessage(msg);
    load();
  };

  return (
    <Container className="py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">Нарушения</h1>
        <div className="d-flex gap-2">
          <Button variant="primary" onClick={() => setFormMode('check')}>
            🔍 Проверить автомобиль
          </Button>
          <Button variant="outline-danger" onClick={() => setFormMode('create')}>
            + Нарушение
          </Button>
        </div>
      </div>

      {message && (
        <Alert variant={message.type} dismissible onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <ButtonGroup className="mb-3">
        <Button variant={onlyOpen ? 'dark' : 'outline-dark'} onClick={() => setOnlyOpen(true)}>
          На рассмотрении
        </Button>
        <Button variant={!onlyOpen ? 'dark' : 'outline-dark'} onClick={() => setOnlyOpen(false)}>
          Все
        </Button>
      </ButtonGroup>

      <Card className="shadow-sm border-0">
        <Card.Body>
          {!violations ? (
            <Loading />
          ) : violations.length === 0 ? (
            <p className="text-muted mb-0">Нарушений нет ✅</p>
          ) : (
            <Table responsive hover className="align-middle mb-0">
              <thead>
                <tr>
                  <th>№</th>
                  <th>Место</th>
                  <th>На месте</th>
                  <th>По брони</th>
                  <th>Описание</th>
                  <th>Время</th>
                  <th>Статус</th>
                </tr>
              </thead>
              <tbody>
                {violations.map((v) => (
                  <tr key={v.id}>
                    <td>{v.id}</td>
                    <td>{v.spot_number}</td>
                    <td>
                      <strong>{v.detected_plate ?? '—'}</strong>
                    </td>
                    <td>{v.booked_plate ?? '—'}</td>
                    <td className="small" style={{ maxWidth: 320, whiteSpace: 'pre-line' }}>
                      {v.description}
                      {v.photo_url && (
                        <div>
                          <a href={v.photo_url} target="_blank" rel="noreferrer">
                            📷 Фото
                          </a>
                        </div>
                      )}
                    </td>
                    <td className="small text-nowrap">{v.timestamp ? formatDateTime(v.timestamp) : '—'}</td>
                    <td>
                      {v.resolved ? (
                        <Badge bg="secondary">{VIOLATION_ACTIONS[v.guard_action ?? ''] ?? 'Обработано'}</Badge>
                      ) : (
                        <Button size="sm" variant="warning" onClick={() => setResolving(v)}>
                          Обработать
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

      {resolving && (
        <ResolveModal
          violation={resolving}
          onClose={() => setResolving(null)}
          onDone={() => done({ type: 'success', text: `Нарушение №${resolving.id} обработано` })}
        />
      )}

      {formMode && (
        <SpotPlateModal mode={formMode} spots={spots} onClose={() => setFormMode(null)} onDone={done} />
      )}
    </Container>
  );
}

// ============================================================
// Обработка нарушения
// ============================================================

function ResolveModal({
  violation,
  onClose,
  onDone,
}: {
  violation: Violation;
  onClose: () => void;
  onDone: () => void;
}) {
  const [action, setAction] = useState('warning');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post(`/guard/violations/${violation.id}/resolve`, { action, comment: comment.trim() || null });
      onDone();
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
          <Modal.Title className="h5">Нарушение №{violation.id}, место {violation.spot_number}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="small text-muted">{violation.description}</p>

          {Object.entries(VIOLATION_ACTIONS).map(([key, label]) => (
            <Form.Check
              key={key}
              type="radio"
              id={`action-${key}`}
              name="action"
              label={label}
              checked={action === key}
              onChange={() => setAction(key)}
            />
          ))}

          <Form.Control
            as="textarea"
            rows={2}
            className="mt-3"
            placeholder="Комментарий (необязательно)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />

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
// Проверка автомобиля / ручное нарушение
// ============================================================

// ============================================================
// Проверка автомобиля / ручное нарушение
// ============================================================

const POLL_MS = 1500;
const POLL_ATTEMPTS = 60;

function SpotPlateModal({
  mode,
  spots,
  onClose,
  onDone,
}: {
  mode: 'check' | 'create';
  spots: Spot[];
  onClose: () => void;
  onDone: (message: Message) => void;
}) {
  const [spotId, setSpotId] = useState('');
  const [plate, setPlate] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Распознавание номера по фото
  const [recognitionId, setRecognitionId] = useState<number | null>(null);
  const [recognizing, setRecognizing] = useState(false);
  const [recInfo, setRecInfo] = useState('');

  const recognize = async (file: File) => {
    if (!spotId) {
      setError('Сначала выберите место');
      return;
    }

    setError('');
    setRecognitionId(null);
    setRecognizing(true);
    setRecInfo('Фото отправлено на распознавание...');

    try {
      const form = new FormData();
      form.append('file', file);
      let task = await api.upload<RecognitionTask>(`/guard/spots/${spotId}/recognize`, form);
      setRecognitionId(task.id);

      // Ждём результат из очереди
      for (let i = 0; i < POLL_ATTEMPTS && task.status === 'pending'; i++) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        task = await api.get<RecognitionTask>(`/guard/recognitions/${task.id}`);
      }

      if (task.status === 'done' && task.plate) {
        setPlate(task.plate);
        setRecInfo(
          `Распознан номер ${task.plate} (уверенность ${Math.round((task.confidence ?? 0) * 100)}%). Проверьте и при необходимости исправьте`
        );
      } else if (task.status === 'done') {
        setRecInfo(`Номер не найден${task.raw_text ? ` (распознано: «${task.raw_text}»)` : ''}. Введите вручную`);
      } else if (task.status === 'failed') {
        setRecInfo(`Ошибка распознавания: ${task.error ?? 'неизвестная'}. Введите номер вручную`);
      } else {
        setRecInfo('Сервис распознавания не ответил. Введите номер вручную');
      }
    } catch (err) {
      setRecInfo('');
      setError(getErrorText(err));
    } finally {
      setRecognizing(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      if (mode === 'check') {
        const result = await api.post<CheckResult>(`/guard/spots/${spotId}/check`, {
          detected_plate: plate,
          recognition_id: recognitionId,
        });
        onDone({ type: result.result === 'match' ? 'success' : 'warning', text: result.message });
      } else {
        const v = await api.post<Violation>('/guard/violations', {
          spot_id: Number(spotId),
          detected_plate: plate,
          description: description.trim() || null,
        });
        onDone({ type: 'warning', text: `Зафиксировано нарушение №${v.id}` });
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
          <Modal.Title className="h5">
            {mode === 'check' ? 'Проверка автомобиля на месте' : 'Новое нарушение'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {mode === 'check' && (
            <p className="small text-muted">
              Номер совпадёт с бронью — въезд подтвердится. Не совпадёт — будет создано нарушение.
            </p>
          )}

          <Form.Group className="mb-3">
            <Form.Label>Парковочное место</Form.Label>
            <Form.Select
              value={spotId}
              onChange={(e) => {
                setSpotId(e.target.value);
                // Фото относится к конкретному месту
                setRecognitionId(null);
                setRecInfo('');
              }}
              required
            >
              <option value="">Выберите место</option>
              {spots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.spot_number} — {SPOT_STATUS[s.status].label}
                </option>
              ))}
            </Form.Select>
          </Form.Group>

          {mode === 'check' && (
            <Form.Group className="mb-3">
              <Form.Label>Фото автомобиля</Form.Label>
              <Form.Control
                type="file"
                accept="image/jpeg,image/png,image/webp"
                // На телефоне откроется камера
                capture="environment"
                disabled={recognizing || !spotId}
                onChange={(e) => {
                  const file = (e.target as HTMLInputElement).files?.[0];
                  if (file) recognize(file);
                }}
              />
              <Form.Text>
                {recognizing ? '⏳ ' : ''}
                {recInfo || 'Номер будет распознан автоматически. Лучше снимать номер крупным планом'}
              </Form.Text>
            </Form.Group>
          )}

          <Form.Group className="mb-3">
            <Form.Label>Номер автомобиля на месте</Form.Label>
            <Form.Control
              placeholder="А123ВС44"
              value={plate}
              onChange={(e) => setPlate(e.target.value.toUpperCase())}
              required
            />
          </Form.Group>

          {mode === 'create' && (
            <Form.Control
              as="textarea"
              rows={2}
              placeholder="Описание (необязательно)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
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
          <Button type="submit" variant={mode === 'check' ? 'primary' : 'danger'} disabled={busy || recognizing}>
            {mode === 'check' ? 'Проверить' : 'Зафиксировать'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
