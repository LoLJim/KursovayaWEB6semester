// Типы данных API (совпадают со схемами backend)

export type Role = 'driver' | 'guard' | 'admin' | 'owner' | 'city' | 'system_admin';

export type SpotStatus = 'free' | 'booked' | 'occupied' | 'inactive';

export type BookingStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'parked'
  | 'completed'
  | 'cancelled'
  | 'expired';

export interface User {
  id: number;
  first_name: string;
  last_name: string;
  phone: string;
  email: string | null;
  role: Role;
  vehicle_number: string | null;
  is_blocked: boolean;
  created_at: string;
}

export interface Parking {
  id: number;
  name: string;
  address: string;
  owner_id: number;
  lat: number;
  lng: number;
  is_active: boolean;
  total_spots: number;
  free_spots: number;
  booked_spots: number;
  occupied_spots: number;
  inactive_spots: number;
}

export interface Spot {
  id: number;
  parking_id: number;
  spot_number: string;
  zone: string | null;
  lat: number;
  lng: number;
  width: number;
  height: number;
  status: SpotStatus;
  price_per_hour: number;
  inactive_reason: string | null;
  last_updated: string | null;
  // [[юго-запад], [северо-восток]]
  bounds: [[number, number], [number, number]];
}

export interface Booking {
  id: number;
  user_id: number;
  spot_id: number;
  spot_number: string;
  parking_id: number;
  parking_name: string;
  vehicle_number: string;
  start_time: string;
  end_time: string;
  entered_at: string | null;
  exited_at: string | null;
  payment_expires_at: string | null;
  price_per_hour: number;
  total_amount: number;
  status: BookingStatus;
  created_at: string | null;
}

export interface BusyInterval {
  start_time: string;
  end_time: string;
}

export interface Violation {
  id: number;
  spot_id: number;
  spot_number: string;
  parking_id: number;
  reporter_id: number | null;
  admin_id: number | null;
  detected_plate: string | null;
  booked_plate: string | null;
  description: string | null;
  photo_url: string | null;
  guard_action: string | null;
  resolved: boolean;
  timestamp: string | null;
}


// ============================================================
// Системный администратор
// ============================================================

export interface Employee {
  user_id: number;
  parking_id: number;
  first_name: string;
  last_name: string;
  phone: string;
  role: Role;
  assigned_at: string | null;
}

// ============================================================
// Охранник
// ============================================================

export interface CheckResult {
  result: 'match' | 'violation';
  message: string;
  booking: Booking | null;
  violation: Violation | null;
}

// ============================================================
// Статистика
// ============================================================

export interface StatsPeriod {
  date_from: string;
  date_to: string;
  days: number;
}

export interface SummaryStats {
  period: StatsPeriod;
  parkings: number;
  total_spots: number;
  free_spots: number;
  booked_spots: number;
  occupied_spots: number;
  inactive_spots: number;
  bookings: number;
  completed_bookings: number;
  cancelled_bookings: number;
  expired_bookings: number;
  net_revenue: number | null;
  open_violations: number;
}

export interface OccupancyStats {
  period: StatsPeriod;
  active_spots: number;
  days: { day: string; bookings: number; occupied_hours: number; occupancy_percent: number }[];
  hours: { hour: number; average_occupied_spots: number; occupancy_percent: number }[];
  peak_hour: number | null;
}

export interface RevenueStats {
  period: StatsPeriod;
  payments_count: number;
  gross: number;
  refunds: number;
  net: number;
  average_check: number;
  revenue_per_spot: number;
  commission_percent: number;
  commission: number;
  owner_income: number;
  days: { day: string; payments: number; gross: number; refunds: number; net: number }[];
}

export interface ViolationStats {
  period: StatsPeriod;
  total: number;
  open: number;
  resolved: number;
  by_action: Record<string, number>;
  top_spots: { spot_id: number; spot_number: string; count: number }[];
  days: { day: string; count: number }[];
}

export interface CityStats {
  period: StatsPeriod;
  parkings: number;
  total_spots: number;
  free_spots: number;
  booked_spots: number;
  occupied_spots: number;
  inactive_spots: number;
  bookings: number;
  active_bookings: number;
  violations: number;
}

export interface RecognitionTask {
  id: number;
  spot_id: number;
  status: 'pending' | 'done' | 'failed';
  plate: string | null;
  confidence: number | null;
  raw_text: string | null;
  error: string | null;
  photo_url: string;
  created_at: string | null;
  completed_at: string | null;
}
