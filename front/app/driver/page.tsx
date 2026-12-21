'use client';
import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';

const ParkingMap = dynamic(() => import('../components/Map'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: '500px',
        background: '#f0f0f0',
        borderRadius: '12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      Загрузка карты...
    </div>
  ),
});

const API_URL = '/api';
const PLATE_REGEX = /^[АВЕКМНОРСТУХ]\d{3}[АВЕКМНОРСТУХ]{2}\d{2,3}$/i;

export default function DriverPage() {
  const [selectedSpot, setSelectedSpot] = useState<any>(null);
  const [carNumber, setCarNumber] = useState('');
  const [carNumberError, setCarNumberError] = useState('');
  const [message, setMessage] = useState('');
  const [bookingId, setBookingId] = useState<number | null>(null);

  // Валидация номера автомобиля
  const validateCarNumber = (number: string): boolean => {
    const trimmed = number.trim().toUpperCase();
    if (!trimmed) {
      setCarNumberError('Введите номер автомобиля');
      return false;
    }
    if (!PLATE_REGEX.test(trimmed)) {
      setCarNumberError('Неверный формат номера. Пример: А123ВС77');
      return false;
    }
    setCarNumberError('');
    return true;
  };

  const handleCarNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.toUpperCase();
    setCarNumber(value);
    if (value) {
      validateCarNumber(value);
    } else {
      setCarNumberError('');
    }
  };

  const handleBook = async () => {
    if (!selectedSpot) {
      setMessage('❌ Выберите место на карте');
      return;
    }

    const trimmedNumber = carNumber.trim().toUpperCase();
    if (!validateCarNumber(trimmedNumber)) {
      return;
    }

    try {
      const res = await fetch(`${API_URL}/bookings/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          spot_id: selectedSpot.id,
          vehicle_number: trimmedNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setBookingId(data.id);
      setMessage(`✅ Место ${selectedSpot.id} успешно забронировано!`);
      setSelectedSpot(null);
      setCarNumber('');
      setCarNumberError('');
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
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
        }}
      >
        <h1 style={{ color: '#333' }}>🚗 Водитель</h1>
      </div>

      <div
        style={{
          marginBottom: '20px',
          padding: '16px',
          background: '#e8f5e9',
          borderRadius: '12px',
        }}
      >
        <p style={{ margin: 0, color: '#2e7d32' }}>
          📌 <strong>Формат номера:</strong> А123ВС77 (буква, 3 цифры, 2 буквы,
          2-3 цифры региона)
        </p>
        <p style={{ margin: '5px 0 0 0', fontSize: '12px', color: '#2e7d32' }}>
          Допустимые буквы: А, В, Е, К, М, Н, О, Р, С, Т, У, Х
        </p>
      </div>

      <ParkingMap onSpotSelect={setSelectedSpot} />

      {message && (
        <div
          style={{
            marginTop: '20px',
            padding: '12px',
            background: message.includes('✅') ? '#d4edda' : '#f8d7da',
            borderRadius: '8px',
            color: message.includes('✅') ? '#155724' : '#721c24',
          }}
        >
          {message}
        </div>
      )}

      {selectedSpot && (
        <div
          style={{
            marginTop: '20px',
            padding: '20px',
            background: 'white',
            borderRadius: '12px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
          }}
        >
          <h2 style={{ marginTop: 0 }}>📍 Место #{selectedSpot.id}</h2>
          <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
            <div>
              <strong>💰 Цена:</strong> {selectedSpot.price_per_hour} ₽/час
            </div>
            <div>
              <strong>📏 Размер:</strong> {selectedSpot.width}×
              {selectedSpot.height} м
            </div>
          </div>
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                type="text"
                placeholder="Номер автомобиля (А123ВС77)"
                value={carNumber}
                onChange={handleCarNumberChange}
                style={{
                  flex: 1,
                  padding: '10px',
                  border: carNumberError
                    ? '1px solid #dc3545'
                    : '1px solid #ccc',
                  borderRadius: '8px',
                  outline: 'none',
                }}
              />
              <button
                onClick={handleBook}
                disabled={!!carNumberError || !carNumber.trim()}
                style={{
                  padding: '10px 24px',
                  background:
                    !!carNumberError || !carNumber.trim()
                      ? '#6c757d'
                      : '#28a745',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  cursor:
                    !!carNumberError || !carNumber.trim()
                      ? 'not-allowed'
                      : 'pointer',
                }}
              >
                Забронировать
              </button>
            </div>
            {carNumberError && (
              <div style={{ color: '#dc3545', fontSize: '14px' }}>
                ❌ {carNumberError}
              </div>
            )}
          </div>
        </div>
      )}

      {bookingId && (
        <div
          style={{
            marginTop: '20px',
            padding: '20px',
            background: '#fff3cd',
            borderRadius: '12px',
            border: '1px solid #ffc107',
          }}
        >
          <h3 style={{ marginTop: 0 }}>
            🎫 Активное бронирование #{bookingId}
          </h3>
          <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
            <button
              onClick={handleEnter}
              style={{
                padding: '10px 24px',
                background: '#007bff',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
              }}
            >
              🚪 Въехать
            </button>
            <button
              onClick={handleExit}
              style={{
                padding: '10px 24px',
                background: '#6c757d',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
              }}
            >
              🏁 Выехать
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
