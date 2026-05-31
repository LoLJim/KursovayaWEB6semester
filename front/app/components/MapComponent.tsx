'use client';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useState } from 'react';

const API_URL = 'http://localhost:8000/api';

const statusConfig: Record<string, { color: string; label: string }> = {
  free: { color: '#28a745', label: 'Свободно' },
  booked: { color: '#ffc107', label: 'Забронировано' },
  occupied: { color: '#dc3545', label: 'Занято' },
  inactive: { color: '#6c757d', label: 'Неактивно' },
};

export default function MapComponent({ onSpotSelect }: { onSpotSelect?: (spot: any) => void }) {
  const [spots, setSpots] = useState([]);

  const fetchSpots = async () => {
    try {
      const res = await fetch(`${API_URL}/spots`);
      const data = await res.json();
      setSpots(data);
    } catch (error) {
      console.error('Ошибка загрузки мест:', error);
    }
  };

  useEffect(() => {
    fetchSpots();
    const interval = setInterval(fetchSpots, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <MapContainer center={[55.751244, 37.618423]} zoom={16} style={{ height: '500px', width: '100%' }}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {spots.map((spot: any) => (
        <CircleMarker
          key={spot.id}
          center={[spot.lat, spot.lng]}
          radius={12}
          color={statusConfig[spot.status]?.color || '#6c757d'}
          fillColor={statusConfig[spot.status]?.color || '#6c757d'}
          fillOpacity={0.7}
          eventHandlers={{ click: () => onSpotSelect && spot.status === 'free' && onSpotSelect(spot) }}
          className={spot.status === 'free' ? 'cursor-pointer' : 'opacity-50'}
        >
          <Popup>
            <div className="text-center">
              <strong>Место #{spot.id}</strong><br/>
              {spot.width}×{spot.height} м<br/>
              {spot.price_per_hour} ₽/час<br/>
              <span className={`status-badge status-${spot.status}`}>
                {statusConfig[spot.status]?.label}
              </span>
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}