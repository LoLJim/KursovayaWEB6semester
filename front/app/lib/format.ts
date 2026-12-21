import type { BookingStatus, Role, SpotStatus } from './types';

// Кострома живёт по московскому времени
const TZ = 'Europe/Moscow';

type DateLike = string | number | Date;

// ============================================================
// Роли
// ============================================================

export const ALL_ROLES: Role[] = ['driver', 'guard', 'admin', 'owner', 'city', 'system_admin'];

export const ROLE_LABELS: Record<Role, string> = {
  driver: 'Водитель',
  guard: 'Охранник',
  admin: 'Администратор',
  owner: 'Владелец',
  city: 'Городские власти',
  system_admin: 'Системный администратор',
};

// Стартовая страница каждой роли
export const ROLE_HOME: Record<Role, string> = {
  driver: '/driver',
  guard: '/guard',
  admin: '/admin',
  owner: '/owner',
  city: '/city',
  system_admin: '/system',
};

// ============================================================
// Статусы
// ============================================================

export const SPOT_STATUS: Record<SpotStatus, { label: string; variant: string; color: string }> = {
  free: { label: 'Свободно', variant: 'success', color: '#28a745' },
  booked: { label: 'Забронировано', variant: 'warning', color: '#ffc107' },
  occupied: { label: 'Занято', variant: 'danger', color: '#dc3545' },
  inactive: { label: 'Отключено', variant: 'secondary', color: '#6c757d' },
};

export const BOOKING_STATUS: Record<BookingStatus, { label: string; variant: string }> = {
  pending_payment: { label: 'Ожидает оплаты', variant: 'warning' },
  confirmed: { label: 'Оплачено', variant: 'primary' },
  parked: { label: 'На парковке', variant: 'success' },
  completed: { label: 'Завершено', variant: 'secondary' },
  cancelled: { label: 'Отменено', variant: 'dark' },
  expired: { label: 'Истекло', variant: 'danger' },
};

export const VIOLATION_ACTIONS: Record<string, string> = {
  warning: 'Предупреждение',
  block_spot: 'Место заблокировано',
  tow_truck: 'Вызван эвакуатор',
  rejected: 'Не подтвердилось',
};

// ============================================================
// Форматирование
// ============================================================

export function formatDateTime(value: DateLike): string {
  return new Date(value).toLocaleString('ru-RU', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime(value: DateLike): string {
  return new Date(value).toLocaleTimeString('ru-RU', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value: DateLike): string {
  return new Date(value).toLocaleDateString('ru-RU', { timeZone: TZ });
}

export function formatMoney(value: number): string {
  return `${Number(value).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽`;
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} ч` : '', rest ? `${rest} мин` : ''].filter(Boolean).join(' ');
}

// 125 -> «02:05»
export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Значение для <input type="datetime-local"> в местном времени браузера
export function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}
