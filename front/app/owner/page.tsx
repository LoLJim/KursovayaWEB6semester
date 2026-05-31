'use client';
import { useEffect, useState } from 'react';
import { Container, Row, Col, Card, Table, Badge } from 'react-bootstrap';
import Navbar from '../components/Navbar';

const API_URL = 'http://localhost:8000/api';

export default function OwnerPage() {
  const [revenueData, setRevenueData] = useState([]);
  const [occupancy, setOccupancy] = useState<any>(null);
  const [token, setToken] = useState('');

  useEffect(() => {
    setToken(localStorage.getItem('token') || '');
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [revenueRes, occupancyRes] = await Promise.all([
        fetch(`${API_URL}/owner/revenue`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/owner/occupancy`, { headers: { Authorization: `Bearer ${token}` } })
      ]);
      setRevenueData(await revenueRes.json());
      setOccupancy(await occupancyRes.json());
    } catch (error) {
      console.error('Ошибка загрузки:', error);
    }
  };

  return (
    <>
      <Navbar />
      <Container className="py-4">
        <h1 className="mb-4">📊 Владелец парковки</h1>

        {occupancy && (
          <Row className="mb-4">
            <Col md={3}>
              <Card className="text-center shadow-sm border-0 bg-success bg-opacity-10">
                <Card.Body>
                  <h3>{occupancy.total}</h3>
                  <p className="text-muted mb-0">Всего мест</p>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="text-center shadow-sm border-0 bg-danger bg-opacity-10">
                <Card.Body>
                  <h3>{occupancy.occupied}</h3>
                  <p className="text-muted mb-0">Занято</p>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="text-center shadow-sm border-0 bg-warning bg-opacity-10">
                <Card.Body>
                  <h3>{occupancy.booked}</h3>
                  <p className="text-muted mb-0">Забронировано</p>
                </Card.Body>
              </Card>
            </Col>
            <Col md={3}>
              <Card className="text-center shadow-sm border-0 bg-success bg-opacity-10">
                <Card.Body>
                  <h3>{occupancy.free}</h3>
                  <p className="text-muted mb-0">Свободно</p>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        )}

        <Card className="shadow-sm">
          <Card.Body>
            <Card.Title>📈 Бронирования по дням</Card.Title>
            <Table responsive striped>
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Количество бронирований</th>
                  <th>Доход (₽)</th>
                </tr>
              </thead>
              <tbody>
                {revenueData.map((item: any, idx) => (
                  <tr key={idx}>
                    <td>{item.date}</td>
                    <td><Badge bg="primary">{item.bookings}</Badge></td>
                    <td><strong>{item.revenue} ₽</strong></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      </Container>
    </>
  );
}