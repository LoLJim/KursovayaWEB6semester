'use client';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-bootstrap';
import { SPOT_STATUS } from '../lib/format';
import type { Spot } from '../lib/types';

declare global {
  interface Window {
    ymaps?: any;
  }
}

// Скрипт Яндекс.Карт загружается один раз на всё приложение
let loader: Promise<any> | null = null;

function loadYandexMaps(): Promise<any> {
  if (window.ymaps?.Map) return Promise.resolve(window.ymaps);

  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const key = process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY;

      if (!key) {
        loader = null;
        reject(new Error('Не задан ключ Яндекс.Карт: YANDEX_MAPS_KEY в .env.mvp'));
        return;
      }

      const script = document.createElement('script');
      script.src = `https://api-maps.yandex.ru/2.1/?apikey=${key}&lang=ru_RU`;
      script.async = true;
      script.onload = () => window.ymaps.ready(() => resolve(window.ymaps));
      script.onerror = () => {
        loader = null;
        script.remove();
        reject(new Error('Не удалось загрузить Яндекс.Карты'));
      };
      document.head.appendChild(script);
    });
  }

  return loader;
}

interface Props {
  spots: Spot[];
  center: [number, number];
  selectedId?: number | null;
  onSelect?: (spot: Spot) => void;
  isSelectable?: (spot: Spot) => boolean;
  // Клик по пустому месту карты (координаты [широта, долгота])
  onMapClick?: (coords: [number, number]) => void;
  // Метка выбранной точки
  point?: [number, number] | null;
  height?: number;
}

export default function YandexMap({
  spots,
  center,
  selectedId = null,
  onSelect,
  isSelectable = (spot) => spot.status !== 'inactive',
  onMapClick,
  point = null,
  height = 480,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  // Актуальные обработчики без пересоздания объектов карты
  const handlers = useRef({ onSelect, isSelectable, onMapClick });
  handlers.current = { onSelect, isSelectable, onMapClick };

  // Создание карты
  useEffect(() => {
    let cancelled = false;

    loadYandexMaps()
      .then((ymaps) => {
        if (cancelled || !containerRef.current) return;

        const map = new ymaps.Map(containerRef.current, {
          center,
          zoom: 19,
          controls: ['zoomControl', 'fullscreenControl', 'typeSelector'],
        });

        // Срабатывает только при клике мимо мест
        map.events.add('click', (e: any) => {
          const coords = e.get('coords');
          handlers.current.onMapClick?.([coords[0], coords[1]]);
        });

        mapRef.current = map;
        setReady(true);
      })
      .catch((e: Error) => setError(e.message));

    return () => {
      cancelled = true;
      mapRef.current?.destroy();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Смена парковки
  useEffect(() => {
    if (ready) mapRef.current?.setCenter(center);
  }, [ready, center]);

  // Отрисовка мест и выбранной точки
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;

    const ymaps = window.ymaps;
    map.geoObjects.removeAll();

    spots.forEach((spot) => {
      const config = SPOT_STATUS[spot.status];
      const selected = spot.id === selectedId;
      const selectable = !!handlers.current.onSelect && handlers.current.isSelectable(spot);

      const rectangle = new ymaps.Rectangle(
        spot.bounds,
        { hintContent: `${spot.spot_number} — ${config.label}, ${spot.price_per_hour} ₽/ч` },
        {
          fillColor: config.color,
          fillOpacity: selected ? 0.9 : 0.6,
          strokeColor: selected ? '#0d6efd' : config.color,
          strokeWidth: selected ? 4 : 1,
          cursor: selectable ? 'pointer' : 'default',
        }
      );

      if (selectable) {
        rectangle.events.add('click', () => handlers.current.onSelect?.(spot));
      }

      map.geoObjects.add(rectangle);
    });

    if (point) {
      map.geoObjects.add(new ymaps.Placemark(point, {}, { preset: 'islands#blueCircleDotIcon' }));
    }
  }, [ready, spots, selectedId, point]);

  if (error) return <Alert variant="warning">{error}</Alert>;

  return <div ref={containerRef} className="parking-map" style={{ height }} />;
}
