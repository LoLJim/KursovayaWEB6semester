import { Badge } from 'react-bootstrap';
import { BOOKING_STATUS, SPOT_STATUS } from '../lib/format';

export default function StatusBadge({
  status,
  kind = 'spot',
}: {
  status: string;
  kind?: 'spot' | 'booking';
}) {
  const config = kind === 'spot' ? SPOT_STATUS[status] : BOOKING_STATUS[status];
  const variant = config?.variant ?? 'secondary';

  return (
    <Badge bg={variant} text={variant === 'warning' ? 'dark' : undefined}>
      {config?.label ?? status}
    </Badge>
  );
}
