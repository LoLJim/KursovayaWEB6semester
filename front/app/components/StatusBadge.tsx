export default function StatusBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; className: string }> = {
    free: {
      label: 'Свободно',
      className: 'bg-green-100 text-green-700 border-green-200',
    },
    booked: {
      label: 'Забронировано',
      className: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    },
    occupied: {
      label: 'Занято',
      className: 'bg-red-100 text-red-700 border-red-200',
    },
    inactive: {
      label: 'Неактивно',
      className: 'bg-gray-100 text-gray-600 border-gray-200',
    },
  };
  const { label, className } = config[status] || {
    label: status,
    className: 'bg-gray-100 text-gray-600',
  };
  return (
    <span
      className={`px-2 py-1 rounded-full text-xs font-medium border ${className}`}
    >
      {label}
    </span>
  );
}
