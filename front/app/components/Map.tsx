'use client';
import dynamic from 'next/dynamic';

const MapComponent = dynamic(
  () => import('./MapComponent'),
  {
    ssr: false,
    loading: () => (
      <div className="d-flex justify-content-center align-items-center" style={{ height: '500px' }}>
        <div className="spinner-border text-success" role="status">
          <span className="visually-hidden">Загрузка...</span>
        </div>
      </div>
    )
  }
);

export default function ParkingMap({ onSpotSelect }: { onSpotSelect?: (spot: any) => void }) {
  return <MapComponent onSpotSelect={onSpotSelect} />;
}