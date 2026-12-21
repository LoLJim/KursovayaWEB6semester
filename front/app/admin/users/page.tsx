'use client';
import { useEffect, useState } from 'react';
import {
  Container,
  Row,
  Col,
  Card,
  Table,
  Button,
  Badge,
  Modal,
  Form,
  Alert,
} from 'react-bootstrap';
import Navbar from '../../components/Navbar';

const API_URL = '/api';

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [newRole, setNewRole] = useState('');
  const [message, setMessage] = useState<{ text: string; type: string } | null>(
    null
  );

  const roles = [
    { value: 'driver', label: 'Водитель', icon: '🚗' },
    { value: 'guard', label: 'Охранник', icon: '🛡️' },
    { value: 'admin', label: 'Администратор', icon: '⚙️' },
    { value: 'owner', label: 'Владелец', icon: '📊' },
    { value: 'city', label: 'Городские власти', icon: '🏛️' },
  ];

  const fetchUsers = async () => {
    try {
      const res = await fetch(`${API_URL}/auth/admin/users`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Ошибка загрузки');
      const data = await res.json();
      setUsers(data);
    } catch (error) {
      console.error('Ошибка загрузки пользователей:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const openRoleModal = (user: any) => {
    setSelectedUser(user);
    setNewRole(user.role);
    setShowRoleModal(true);
  };

  const handleRoleChange = async () => {
    if (!selectedUser || newRole === selectedUser.role) {
      setShowRoleModal(false);
      return;
    }

    try {
      const res = await fetch(
        `${API_URL}/auth/admin/users/${selectedUser.id}/role?role=${newRole}`,
        {
          method: 'PUT',
          credentials: 'include',
        }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.detail || 'Ошибка изменения роли');
      }

      setMessage({
        text: `✅ Роль пользователя ${selectedUser.phone} изменена на ${newRole}`,
        type: 'success',
      });
      fetchUsers();
    } catch (err: any) {
      setMessage({ text: `❌ ${err.message}`, type: 'danger' });
    } finally {
      setShowRoleModal(false);
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const handleDeleteUser = async (user: any) => {
    try {
      const res = await fetch(`${API_URL}/auth/admin/users/${user.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.detail || 'Ошибка удаления');
      }

      setMessage({
        text: `✅ Пользователь ${user.phone} удалён`,
        type: 'success',
      });
      fetchUsers();
    } catch (err: any) {
      setMessage({ text: `❌ ${err.message}`, type: 'danger' });
    } finally {
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const getRoleBadge = (role: string) => {
    const variants: Record<string, string> = {
      driver: 'success',
      guard: 'warning',
      admin: 'danger',
      owner: 'info',
      city: 'secondary',
    };
    const labels: Record<string, string> = {
      driver: 'Водитель',
      guard: 'Охранник',
      admin: 'Администратор',
      owner: 'Владелец',
      city: 'Городские власти',
    };
    return (
      <Badge bg={variants[role] || 'secondary'}>{labels[role] || role}</Badge>
    );
  };

  return (
    <>
      <Container className="py-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h1>👥 Управление пользователями</h1>
          <Button
            variant="light"
            onClick={() => (window.location.href = '/admin')}
          >
            ← Назад в админку
          </Button>
        </div>

        {message && (
          <Alert variant={message.type} className="mb-4">
            {message.text}
          </Alert>
        )}

        <Card className="shadow-sm">
          <Card.Body>
            <Card.Title>📋 Список пользователей</Card.Title>
            {loading ? (
              <div className="text-center py-4">
                <div className="spinner-border text-success" role="status">
                  <span className="visually-hidden">Загрузка...</span>
                </div>
              </div>
            ) : (
              <Table responsive striped hover>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Телефон</th>
                    <th>Email</th>
                    <th>Имя</th>
                    <th>Фамилия</th>
                    <th>Роль</th>
                    <th>Дата регистрации</th>
                    <th>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user: any) => (
                    <tr key={user.id}>
                      <td>{user.id}</td>
                      <td>{user.phone}</td>
                      <td>{user.email || '—'}</td>
                      <td>{user.first_name || '—'}</td>
                      <td>{user.last_name || '—'}</td>
                      <td>{getRoleBadge(user.role)}</td>
                      <td>
                        {user.created_at
                          ? (() => {
                              const date = new Date(user.created_at);
                              const moscowDate = new Date(
                                date.getTime() + 3 * 60 * 60 * 1000
                              );
                              return moscowDate.toLocaleDateString('ru-RU');
                            })()
                          : '—'}
                      </td>
                      <td>
                        <div className="d-flex gap-2">
                          <Button
                            variant="outline-warning"
                            size="sm"
                            onClick={() => openRoleModal(user)}
                            title="Изменить роль"
                          >
                            🔄
                          </Button>
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => handleDeleteUser(user)}
                            title="Удалить пользователя"
                          >
                            🗑️
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card.Body>
        </Card>

        {/* Модальное окно для смены роли */}
        <Modal show={showRoleModal} onHide={() => setShowRoleModal(false)}>
          <Modal.Header closeButton>
            <Modal.Title>Смена роли пользователя</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <p>
              <strong>Пользователь:</strong> {selectedUser?.phone}
            </p>
            <p>
              <strong>Текущая роль:</strong> {getRoleBadge(selectedUser?.role)}
            </p>
            <Form.Group>
              <Form.Label>Новая роль</Form.Label>
              <Form.Select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
              >
                {roles.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.icon} {role.label}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowRoleModal(false)}>
              Отмена
            </Button>
            <Button variant="primary" onClick={handleRoleChange}>
              Сохранить
            </Button>
          </Modal.Footer>
        </Modal>
      </Container>
    </>
  );
}
