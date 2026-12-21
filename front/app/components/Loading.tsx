import { Spinner } from 'react-bootstrap';

export default function Loading({ text = 'Загрузка...' }: { text?: string }) {
  return (
    <div className="d-flex flex-column align-items-center justify-content-center py-5 text-muted">
      <Spinner animation="border" variant="success" className="mb-2" />
      {text}
    </div>
  );
}
