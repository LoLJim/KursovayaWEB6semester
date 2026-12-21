'use client';
import dynamic from 'next/dynamic';

const MapComponent = dynamic(() => import('./MapComponent'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: '500px',
        width: '100%',
        borderRadius: '12px',
        backgroundColor: '#f0f0f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '16px',
        color: '#666',
      }}
    >
      🗺️ Загрузка карты...
    </div>
  ),
});

export default function ParkingMap({
  onSpotSelect,
}: {
  onSpotSelect?: (spot: any) => void;
}) {
  return <MapComponent onSpotSelect={onSpotSelect} />;
}
