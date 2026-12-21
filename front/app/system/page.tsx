'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Container, Form, Modal, Row, Tab, Table, Tabs } from 'react-bootstrap';
import Loading from '../components/Loading';
import RoleGuard from '../components/RoleGuard';
import { useAuth } from '../context/AuthContext';
import { api, getErrorText } from '../lib/api';
import { ALL_ROLES, ROLE_LABELS } from '../lib/format';
import type { Employee, Parking, Role, User } from '../lib/types';

type Message = { type: 'success' | 'danger'; text: string } | null;

export default function SystemPage() {
  return (
    <RoleGuard roles={['system_admin']}>
      <Container className="py-4">
        <h1 className="h3 mb-3">Системный администратор</h1>
        <Tabs defaultActiveKey="users" className="mb-3" mountOnEnter>
          <Tab eventKey="users" title="Пользователи">
            <UsersTab />
          </Tab>
          <Tab eventKey="parkings" title="Парковки">
            <ParkingsTab />
          </Tab>
        </Tabs>
      </Container>
    </RoleGuard>
  );
}

// ============================================================
// Пользователи
// ============================================================

function UsersTab() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[] | null>(null);
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState<Message>(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (role) params.set('role', role);
    if (search.trim()) params.set('search', search.trim());
    try {
      setUsers(await api.get<User[]>(`/system/users?${params}`));
    } catch (e) {
      setMessage({ type: 'danger', text: getErrorText(e) });
    }
  }, [role, search]);

  // Поиск с задержкой, чтобы не отправлять запрос на каждую букву
  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  const run = async (action: () => Promise<string>) => {
    setMessage(null);
    try {
      setMessage({ type: 'success', text: await action() });
    } catch (e) {
      setMessage({ type: 'danger', text: getErrorText(e) });
    } finally {
      load();
    }
  };

  const changeRole = (u: User, newRole: Role) => {
    if (!window.confirm(`Сменить роль ${u.first_name} ${u.last_name} на «${ROLE_LABELS[newRole]}»?`)) {
      load();
      return;
    }
    run(async () => {
      await api.put(`/system/users/${u.id}/role`, { role: newRole });
      return `Роль изменена на «${ROLE_LABELS[newRole]}»`;
    });
  };

  const toggleBlock = (u: User) =>
    run(async () => {
      await api.put(`/system/users/${u.id}/block`, { is_blocked: !u.is_blocked });
      return u.is_blocked ? 'Пользователь разблокирован' : 'Пользователь заблокирован';
    });

  return (
    <>
      {message && (
        <Alert variant={message.type} dismissible onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Card className="shadow-sm border-0">
        <Card.Body>
          <div className="d-flex flex-wrap gap-2 mb-3">
            <Form.Control
              placeholder="Поиск по имени или телефону"
              style={{ maxWidth: 280 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Form.Select style={{ maxWidth: 240 }} value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">Все роли</option>
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Form.Select>
            <Button variant="success" className="ms-auto" onClick={() => setShowCreate(true)}>
              + Сотрудник
            </Button>
          </div>

          {!users ? (
            <Loading />
          ) : (
            <Table responsive hover size="sm" className="align-middle mb-0">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>ФИО</th>
                  <th>Телефон</th>
                  <th>Роль</th>
                  <th>Статус</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.id}</td>
                    <td>
                      {u.last_name} {u.first_name}
                    </td>
                    <td>{u.phone}</td>
                    <td>
                      <Form.Select
                        size="sm"
                        value={u.role}
                        disabled={u.id === me?.id}
                        onChange={(e) => changeRole(u, e.target.value as Role)}
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </Form.Select>
                    </td>
                    <td>
                      {u.is_blocked ? <Badge bg="danger">Заблокирован</Badge> : <Badge bg="success">Активен</Badge>}
                    </td>
                    <td className="text-end">
                      {u.id !== me?.id && (
                        <Button
                          size="sm"
                          variant={u.is_blocked ? 'outline-success' : 'outline-danger'}
                          onClick={() => toggleBlock(u)}
                        >
                          {u.is_blocked ? 'Разблокировать' : 'Заблокировать'}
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

      {showCreate && (
        <CreateUserModal
          onClose={() => setShowCreate(false)}
          onDone={(u) => {
            setShowCreate(false);
            setMessage({ type: 'success', text: `Создан пользователь ${u.last_name} ${u.first_name}` });
            load();
          }}
        />
      )}
    </>
  );
}

function CreateUserModal({ onClose, onDone }: { onClose: () => void; onDone: (u: User) => void }) {
  const [form, setForm] = useState({
    last_name: '',
    first_name: '',
    phone: '',
    email: '',
    password: '',
    role: 'admin' as Role,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (field: keyof typeof form) => (e: React.ChangeEvent<any>) =>
    setForm({ ...form, [field]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onDone(await api.post<User>('/system/users', { ...form, email: form.email.trim() || null }));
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
          <Modal.Title className="h5">Новый сотрудник</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Row>
            <Form.Group as={Col} xs={6} className="mb-3">
              <Form.Label>Фамилия</Form.Label>
              <Form.Control value={form.last_name} onChange={set('last_name')} required />
            </Form.Group>
            <Form.Group as={Col} xs={6} className="mb-3">
              <Form.Label>Имя</Form.Label>
              <Form.Control value={form.first_name} onChange={set('first_name')} required />
            </Form.Group>
            <Form.Group as={Col} xs={6} className="mb-3">
              <Form.Label>Телефон</Form.Label>
              <Form.Control placeholder="+79..." value={form.phone} onChange={set('phone')} required />
            </Form.Group>
            <Form.Group as={Col} xs={6} className="mb-3">
              <Form.Label>Email</Form.Label>
              <Form.Control type="email" value={form.email} onChange={set('email')} />
            </Form.Group>
            <Form.Group as={Col} xs={6} className="mb-3">
              <Form.Label>Пароль</Form.Label>
              <Form.Control type="text" value={form.password} onChange={set('password')} minLength={8} required />
              <Form.Text>Не меньше 8 символов</Form.Text>
            </Form.Group>
            <Form.Group as={Col} xs={6} className="mb-3">
              <Form.Label>Роль</Form.Label>
              <Form.Select value={form.role} onChange={set('role')}>
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
          </Row>
          {error && <Alert variant="danger" className="mb-0">{error}</Alert>}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" variant="success" disabled={busy}>
            Создать
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

// ============================================================
// Парковки
// ============================================================

function ParkingsTab() {
  const [parkings, setParkings] = useState<Parking[] | null>(null);
  const [owners, setOwners] = useState<User[]>([]);
  const [message, setMessage] = useState<Message>(null);
  const [editing, setEditing] = useState<Parking | 'new' | null>(null);
  const [staffFor, setStaffFor] = useState<Parking | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, ownerList] = await Promise.all([
        api.get<Parking[]>('/system/parkings'),
        api.get<User[]>('/system/users?role=owner'),
      ]);
      setParkings(list);
      setOwners(ownerList);
    } catch (e) {
      setMessage({ type: 'danger', text: getErrorText(e) });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const ownerName = (id: number) => {
    const o = owners.find((u) => u.id === id);
    return o ? `${o.last_name} ${o.first_name}` : `#${id}`;
  };

  const toggleActive = async (p: Parking) => {
    if (p.is_active && !window.confirm(`Отключить парковку «${p.name}»?`)) return;
    setMessage(null);
    try {
      if (p.is_active) {
        const r = await api.del<{ message: string }>(`/system/parkings/${p.id}`);
        setMessage({ type: 'success', text: r.message });
      } else {
        await api.post(`/system/parkings/${p.id}/restore`);
        setMessage({ type: 'success', text: `Парковка «${p.name}» включена` });
      }
    } catch (e) {
      setMessage({ type: 'danger', text: getErrorText(e) });
    } finally {
      load();
    }
  };

  if (!parkings) return <Loading />;

  return (
    <>
      {message && (
        <Alert variant={message.type} dismissible onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Card className="shadow-sm border-0">
        <Card.Body>
          <div className="d-flex justify-content-end mb-3">
            <Button variant="success" onClick={() => setEditing('new')}>
              + Парковка
            </Button>
          </div>

          <Table responsive hover size="sm" className="align-middle mb-0">
            <thead>
              <tr>
                <th>ID</th>
                <th>Название</th>
                <th>Владелец</th>
                <th>Места</th>
                <th>Статус</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {parkings.map((p) => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td>
                    {p.name}
                    <div className="small text-muted">{p.address}</div>
                  </td>
                  <td>{ownerName(p.owner_id)}</td>
                  <td>
                    {p.free_spots} своб. / {p.total_spots}
                  </td>
                  <td>{p.is_active ? <Badge bg="success">Работает</Badge> : <Badge bg="secondary">Отключена</Badge>}</td>
                  <td className="text-end text-nowrap">
                    <Button size="sm" variant="outline-primary" className="me-1" onClick={() => setEditing(p)}>
                      Изменить
                    </Button>
                    <Button size="sm" variant="outline-dark" className="me-1" onClick={() => setStaffFor(p)}>
                      Сотрудники
                    </Button>
                    <Button
                      size="sm"
                      variant={p.is_active ? 'outline-danger' : 'outline-success'}
                      onClick={() => toggleActive(p)}
                    >
                      {p.is_active ? 'Отключить' : 'Включить'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      {editing && (
        <ParkingModal
          parking={editing === 'new' ? null : editing}
          owners={owners}
          onClose={() => setEditing(null)}
          onDone={(text) => {
            setEditing(null);
            setMessage({ type: 'success', text });
            load();
          }}
        />
      )}

      {staffFor && <EmployeesModal parking={staffFor} onClose={() => setStaffFor(null)} />}
    </>
  );
}

function ParkingModal({
  parking,
  owners,
  onClose,
  onDone,
}: {
  parking: Parking | null;
  owners: User[];
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const [form, setForm] = useState({
    name: parking?.name ?? '',
    address: parking?.address ?? 'г. Кострома, ',
    owner_id: String(parking?.owner_id ?? owners[0]?.id ?? ''),
    lat: String(parking?.lat ?? 57.767),
    lng: String(parking?.lng ?? 40.926),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (field: keyof typeof form) => (e: React.ChangeEvent<any>) =>
    setForm({ ...form, [field]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.owner_id) {
      setError('Сначала создайте пользователя с ролью «Владелец»');
      return;
    }

    const body = {
      name: form.name,
      address: form.address,
      owner_id: Number(form.owner_id),
      lat: Number(form.lat),
      lng: Number(form.lng),
    };

    setBusy(true);
    setError('');
    try {
      if (parking) {
        await api.put(`/system/parkings/${parking.id}`, body);
        onDone(`Парковка «${body.name}» изменена`);
      } else {
        await api.post('/system/parkings', body);
        onDone(`Парковка «${body.name}» создана`);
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
          <Modal.Title className="h5">{parking ? parking.name : 'Новая парковка'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group className="mb-3">
            <Form.Label>Название</Form.Label>
            <Form.Control value={form.name} onChange={set('name')} required />
          </Form.Group>
          <Form.Group className="mb-3">
            <Form.Label>Адрес</Form.Label>
            <Form.Control value={form.address} onChange={set('address')} required />
          </Form.Group>
          <Form.Group className="mb-3">
            <Form.Label>Владелец</Form.Label>
            <Form.Select value={form.owner_id} onChange={set('owner_id')} required>
              {owners.length === 0 && <option value="">Нет пользователей с ролью «Владелец»</option>}
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.last_name} {o.first_name} ({o.phone})
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          <Row>
            <Form.Group as={Col} className="mb-3">
              <Form.Label>Широта</Form.Label>
              <Form.Control type="number" step="any" value={form.lat} onChange={set('lat')} required />
            </Form.Group>
            <Form.Group as={Col} className="mb-3">
              <Form.Label>Долгота</Form.Label>
              <Form.Control type="number" step="any" value={form.lng} onChange={set('lng')} required />
            </Form.Group>
          </Row>
          <p className="small text-muted mb-0">Координаты центра парковки — карта откроется на них</p>
          {error && <Alert variant="danger" className="mt-3 mb-0">{error}</Alert>}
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

function EmployeesModal({ parking, onClose }: { parking: Parking; onClose: () => void }) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [candidates, setCandidates] = useState<User[]>([]);
  const [userId, setUserId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [list, users] = await Promise.all([
        api.get<Employee[]>(`/system/parkings/${parking.id}/employees`),
        api.get<User[]>('/system/users'),
      ]);
      setEmployees(list);
      setCandidates(
        users.filter(
          (u) => (u.role === 'admin' || u.role === 'guard') && !u.is_blocked && !list.some((e) => e.user_id === u.id)
        )
      );
    } catch (e) {
      setError(getErrorText(e));
    }
  }, [parking.id]);

  useEffect(() => {
    load();
  }, [load]);

  const assign = async () => {
    if (!userId) return;
    setError('');
    try {
      await api.post(`/system/parkings/${parking.id}/employees`, { user_id: Number(userId) });
      setUserId('');
      load();
    } catch (e) {
      setError(getErrorText(e));
    }
  };

  const remove = async (id: number) => {
    setError('');
    try {
      await api.del(`/system/parkings/${parking.id}/employees/${id}`);
      load();
    } catch (e) {
      setError(getErrorText(e));
    }
  };

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title className="h5">Сотрудники: {parking.name}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {employees.length === 0 ? (
          <p className="text-muted">Сотрудники не назначены</p>
        ) : (
          <Table size="sm" className="align-middle">
            <tbody>
              {employees.map((e) => (
                <tr key={e.user_id}>
                  <td>
                    {e.last_name} {e.first_name}
                    <div className="small text-muted">{e.phone}</div>
                  </td>
                  <td>{ROLE_LABELS[e.role]}</td>
                  <td className="text-end">
                    <Button size="sm" variant="outline-danger" onClick={() => remove(e.user_id)}>
                      Снять
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        <div className="d-flex gap-2">
          <Form.Select value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">Администратор или охранник</option>
            {candidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.last_name} {u.first_name} — {ROLE_LABELS[u.role]}
              </option>
            ))}
          </Form.Select>
          <Button variant="success" onClick={assign} disabled={!userId}>
            Назначить
          </Button>
        </div>
        <p className="small text-muted mt-2 mb-0">
          Сотрудник работает только на одной парковке: при назначении он переводится сюда
        </p>
        {error && <Alert variant="danger" className="mt-3 mb-0">{error}</Alert>}
      </Modal.Body>
    </Modal>
  );
}
