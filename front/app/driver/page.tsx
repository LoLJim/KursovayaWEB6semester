'use client';
import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';

const ParkingMap = dynamic(() => import('../components/Map'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '500px', background: '#f0f0f0', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      Загрузка карты...
    </div>
  ),
});

const API_URL = '/api';

export default function DriverPage() {
  const [selectedSpot, setSelectedSpot] = useState<any>(null);
  const [carNumber, setCarNumber] = useState('');
  const [message, setMessage] = useState('');
  const [bookingId, setBookingId] = useState<number | null>(null);

  const handleBook = async () => {
    if (!selectedSpot || !carNumber) {
      setMessage('❌ Заполните все поля');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/bookings/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ spot_id: selectedSpot.id, vehicle_number: carNumber })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setBookingId(data.id);
      setMessage(`✅ Место ${selectedSpot.id} успешно забронировано!`);
      setSelectedSpot(null);
      setCarNumber('');
    } catch (err: any) {
      setMessage(`❌ ${err.message}`);
    }
  };

  const handleEnter = async () => {
    if (!bookingId) return;
    try {
      const res = await fetch(`${API_URL}/bookings/${bookingId}/enter`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Ошибка въезда');
      setMessage('🚗 Въезд разрешён!');
    } catch (err: any) {
      setMessage(`❌ ${err.message}`);
    }
  };

  const handleExit = async () => {
    if (!bookingId) return;
    try {
      const res = await fetch(`${API_URL}/bookings/${bookingId}/exit`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Ошибка выезда');
      setMessage('👋 Выезд завершён. Спасибо!');
      setBookingId(null);
    } catch (err: any) {
      setMessage(`❌ ${err.message}`);
    }
  };

  const logout = () => {

    localStorage.removeItem('role');
    window.location.href = '/login';
  };

  return (
    <div style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1 style={{ color: '#333' }}>🚗 Водитель</h1>
        <button onClick={logout} style={{ padding: '8px 16px', background: '#dc3545', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
          Выйти
        </button>
      </div>

      <div style={{ marginBottom: '20px', padding: '16px', background: '#e8f5e9', borderRadius: '12px' }}>
        <p style={{ margin: 0, color: '#2e7d32' }}>Выберите свободное место на карте (зелёные прямоугольники) и забронируйте его</p>
      </div>

      <ParkingMap onSpotSelect={setSelectedSpot} />

      {message && (
        <div style={{ marginTop: '20px', padding: '12px', background: message.includes('✅') ? '#d4edda' : '#f8d7da', borderRadius: '8px', color: message.includes('✅') ? '#155724' : '#721c24' }}>
          {message}
        </div>
      )}

      {selectedSpot && (
        <div style={{ marginTop: '20px', padding: '20px', background: 'white', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
          <h2 style={{ marginTop: 0 }}>📍 Место #{selectedSpot.id}</h2>
          <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
            <div><strong>💰 Цена:</strong> {selectedSpot.price_per_hour} ₽/час</div>
            <div><strong>📏 Размер:</strong> {selectedSpot.width}×{selectedSpot.height} м</div>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <input
              type="text"
              placeholder="Номер автомобиля (А123ВС77)"
              value={carNumber}
              onChange={e => setCarNumber(e.target.value)}
              style={{ flex: 1, padding: '10px', border: '1px solid #ccc', borderRadius: '8px' }}
            />
            <button onClick={handleBook} style={{ padding: '10px 24px', background: '#28a745', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
              Забронировать
            </button>
          </div>
        </div>
      )}

      {bookingId && (
        <div style={{ marginTop: '20px', padding: '20px', background: '#fff3cd', borderRadius: '12px', border: '1px solid #ffc107' }}>
          <h3 style={{ marginTop: 0 }}>🎫 Активное бронирование #{bookingId}</h3>
          <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
            <button onClick={handleEnter} style={{ padding: '10px 24px', background: '#007bff', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
              🚪 Въехать
            </button>
            <button onClick={handleExit} style={{ padding: '10px 24px', background: '#6c757d', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
              🏁 Выехать
            </button>
          </div>
        </div>
      )}
    </div>
  );
}