'use client';
import { useEffect, useRef, useState } from 'react';

const API_URL = '/api';

const statusConfig: Record<string, { color: string; label: string }> = {
  free: { color: '#28a745', label: 'Свободно' },
  booked: { color: '#ffc107', label: 'Забронировано' },
  occupied: { color: '#dc3545', label: 'Занято' },
  inactive: { color: '#6c757d', label: 'Неактивно' },
};

// Константа для перевода метров в градусы (приблизительно)
// 1 градус ≈ 111 000 метров
const METERS_TO_DEGREES = 0.000009;

export default function MapComponent({ onSpotSelect }: { onSpotSelect?: (spot: any) => void }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [spots, setSpots] = useState([]);
  const [map, setMap] = useState<any>(null);
  const [ymapsReady, setYmapsReady] = useState(false);

  // Загрузка мест с сервера
  const fetchSpots = async () => {
    try {
      const res = await fetch(`${API_URL}/spots`, {
        credentials: 'include',
      });
      const data = await res.json();
      setSpots(data);
    } catch (error) {
      console.error('Ошибка загрузки мест:', error);
    }
  };

  // Периодическое обновление мест
  useEffect(() => {
    fetchSpots();
    const interval = setInterval(fetchSpots, 30000);
    return () => clearInterval(interval);
  }, []);

  // Загрузка скрипта Яндекс.Карт
  useEffect(() => {
    // Проверяем, есть ли уже скрипт на странице
    if (document.querySelector('script[src*="api-maps.yandex"]')) {
      // Ждём загрузки ymaps
      const checkYmaps = setInterval(() => {
        // @ts-ignore
        if (window.ymaps) {
          clearInterval(checkYmaps);
          // @ts-ignore
          ymaps.ready(() => {
            setYmapsReady(true);
          });
        }
      }, 100);
      return;
    }

    // Создаём и загружаем скрипт
    const script = document.createElement('script');
    script.src = 'https://api-maps.yandex.ru/2.1/?apikey=9ddc8beb-2b75-4673-823a-2176e439f39e&lang=ru_RU';
    script.async = true;
    script.onload = () => {
      // @ts-ignore
      ymaps.ready(() => {
        setYmapsReady(true);
      });
    };
    script.onerror = () => {
      console.error('Ошибка загрузки Яндекс.Карт');
    };
    document.head.appendChild(script);
  }, []);

  // Инициализация карты
  useEffect(() => {
    if (!ymapsReady || !mapRef.current || map) return;

    try {
      // @ts-ignore
      const mapInstance = new ymaps.Map(mapRef.current, {
        center: [55.751244, 37.618423],
        zoom: 17,
        controls: ['zoomControl', 'fullscreenControl'],
      });

      setMap(mapInstance);
    } catch (error) {
      console.error('Ошибка инициализации карты:', error);
    }
  }, [ymapsReady, map]);

  // Добавление прямоугольников на карту
  useEffect(() => {
    if (!map || spots.length === 0) return;

    try {
      // Очищаем старые метки
      // @ts-ignore
      map.geoObjects.removeAll();

      spots.forEach((spot: any) => {
        const color = statusConfig[spot.status]?.color || '#6c757d';
        const label = statusConfig[spot.status]?.label || 'Неактивно';

        // Вычисляем координаты прямоугольника на основе реальных размеров
        const halfWidthDeg = (spot.width / 2) * METERS_TO_DEGREES;
        const halfHeightDeg = (spot.height / 2) * METERS_TO_DEGREES;

        // Юго-западный угол (левая нижняя точка)
        const southWest = [spot.lat - halfHeightDeg, spot.lng - halfWidthDeg];
        // Северо-восточный угол (правая верхняя точка)
        const northEast = [spot.lat + halfHeightDeg, spot.lng + halfWidthDeg];

        // @ts-ignore
        const rectangle = new ymaps.Rectangle(
          [southWest, northEast],
          {
            hintContent: `Место ${spot.id} - ${label}`,
            balloonContent: `
              <div style="text-align: center; padding: 10px; min-width: 150px;">
                <strong style="font-size: 16px;">Место #${spot.id}</strong><br/>
                📏 ${spot.width}×${spot.height} м<br/>
                💰 ${spot.price_per_hour} ₽/час<br/>
                <span style="display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; margin-top: 8px; background: ${color}20; color: ${color};">
                  ${label}
                </span>
              </div>
            `,
          },
          {
            fillColor: color + '80',  // Заливка с прозрачностью 50%
            strokeColor: color,        // Цвет границы
            strokeWidth: 2,            // Толщина границы
            cursor: spot.status === 'free' ? 'pointer' : 'default',
          }
        );

        // Обработчик клика (только для свободных мест)
        if (spot.status === 'free' && onSpotSelect) {
          rectangle.events.add('click', () => {
            onSpotSelect(spot);
          });
        }

        // Добавляем прямоугольник на карту
        // @ts-ignore
        map.geoObjects.add(rectangle);
      });
    } catch (error) {
      console.error('Ошибка добавления прямоугольников:', error);
    }
  }, [map, spots, onSpotSelect]);

  return (
    <div
      ref={mapRef}
      style={{
        height: '500px',
        width: '100%',
        borderRadius: '12px',
        backgroundColor: '#f0f0f0',
      }}
    />
  );
}