'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Container, Row, Col, Card, Form, Button, Alert, InputGroup } from 'react-bootstrap';

const API_URL = 'http://localhost:8000/api';

// Типы для формы
interface FormData {
  secondname: string;
  name: string;
  login: string;
  email: string;
  password: string;
  repeatpassword: string;
  age: string;
  sex: string;
  agree: boolean;
}

interface Errors {
  secondname?: string;
  name?: string;
  login?: string;
  email?: string;
  password?: string;
  repeatpassword?: string;
  age?: string;
  sex?: string;
  agree?: string;
}

export default function RegisterPage() {
  const router = useRouter();

  // Состояния формы
  const [formData, setFormData] = useState<FormData>({
    secondname: '',
    name: '',
    login: '',
    email: '',
    password: '',
    repeatpassword: '',
    age: '',
    sex: '',
    agree: false
  });

  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  // Состояния для проверки уникальности
  const [loginChecking, setLoginChecking] = useState(false);
  const [loginAvailable, setLoginAvailable] = useState<boolean | null>(null);
  const [emailChecking, setEmailChecking] = useState(false);
  const [emailAvailable, setEmailAvailable] = useState<boolean | null>(null);

  // Таймеры для debounce
  const loginTimeoutRef = useRef<NodeJS.Timeout>();
  const emailTimeoutRef = useRef<NodeJS.Timeout>();

  // Состояния для показа пароля
  const [showPassword, setShowPassword] = useState(false);
  const [showRepeatPassword, setShowRepeatPassword] = useState(false);

  // Валидация полей
  const validateField = useCallback((name: keyof FormData, value: any): string => {
    switch (name) {
      case 'secondname': {
        const val = value.trim();
        if (!val) return 'Фамилия не может быть пустой';
        if (val.length < 2) return 'Фамилия должна содержать минимум 2 символа';
        if (val.length > 15) return 'Фамилия должна содержать максимум 15 символов';
        // Проверка на допустимые символы (буквы и дефис)
        if (!/^[a-zA-Zа-яА-ЯёЁ-]+$/.test(val)) return 'Фамилия должна содержать только буквы и дефис';
        return '';
      }

      case 'name': {
        const val = value.trim();
        if (!val) return 'Имя не может быть пустым';
        if (val.length < 2) return 'Имя должно содержать минимум 2 символа';
        if (val.length > 15) return 'Имя должно содержать максимум 15 символов';
        if (!/^[a-zA-Zа-яА-ЯёЁ\s-]+$/.test(val)) return 'Имя может содержать только буквы, пробелы и дефис';
        return '';
      }

      case 'login': {
        const val = value.trim();
        if (!val) return 'Логин не может быть пустым';
        if (val.length < 6) return 'Логин должен содержать минимум 6 символов';
        if (val.length > 20) return 'Логин должен содержать максимум 20 символов';
        if (!/^[a-zA-Zа-яА-Я0-9_]+$/.test(val)) return 'Логин может содержать только буквы, цифры и знак подчеркивания';
        return '';
      }

      case 'email': {
        const val = value.trim();
        if (!val) return 'Email не может быть пустым';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) return 'Введите корректный email';
        return '';
      }

      case 'password': {
        const val = value;
        if (!val) return 'Пароль не может быть пустым';
        if (val.length < 8) return 'Пароль должен содержать минимум 8 символов';
        if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&_=+-])/.test(val)) {
          return 'Пароль должен содержать заглавные, строчные буквы, цифры и спецсимволы';
        }
        return '';
      }

      case 'repeatpassword': {
        if (!value) return 'Подтвердите пароль';
        if (value !== formData.password) return 'Пароли не совпадают';
        return '';
      }

      case 'age': {
        if (!value) return 'Выберите возраст';
        return '';
      }

      case 'sex': {
        if (!value) return 'Выберите пол';
        return '';
      }

      case 'agree': {
        if (!value) return 'Необходимо принять лицензионное соглашение';
        return '';
      }

      default:
        return '';
    }
  }, [formData.password]);

  // Обработчик изменения полей
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const newValue = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;

    setFormData(prev => ({ ...prev, [name]: newValue }));

    // Валидация в реальном времени
    const error = validateField(name as keyof FormData, newValue);
    setErrors(prev => ({ ...prev, [name]: error }));
  };

  // Обработчик потери фокуса
  const handleBlur = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name } = e.target;
    setTouched(prev => ({ ...prev, [name]: true }));

    const error = validateField(name as keyof FormData, formData[name as keyof FormData]);
    setErrors(prev => ({ ...prev, [name]: error }));
  };

  // Проверка уникальности логина
  const checkLoginExists = useCallback(async (login: string) => {
    if (login.length < 6) return;

    setLoginChecking(true);
    try {
      // В реальном API нужно добавить эндпоинт для проверки логина
      const res = await fetch(`${API_URL}/auth/check-login?login=${encodeURIComponent(login)}`);
      const data = await res.json();
      const isAvailable = !data.exists;
      setLoginAvailable(isAvailable);

      if (!isAvailable) {
        setErrors(prev => ({ ...prev, login: 'Этот логин уже занят' }));
      } else if (errors.login && errors.login === 'Этот логин уже занят') {
        const newError = validateField('login', login);
        setErrors(prev => ({ ...prev, login: newError }));
      }
    } catch (error) {
      console.error('Ошибка проверки логина:', error);
    } finally {
      setLoginChecking(false);
    }
  }, [errors.login, validateField]);

  // Проверка уникальности email
  const checkEmailExists = useCallback(async (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) return;

    setEmailChecking(true);
    try {
      const res = await fetch(`${API_URL}/auth/check-email?email=${encodeURIComponent(email)}`);
      const data = await res.json();
      const isAvailable = !data.exists;
      setEmailAvailable(isAvailable);

      if (!isAvailable) {
        setErrors(prev => ({ ...prev, email: 'Этот email уже зарегистрирован' }));
      } else if (errors.email && errors.email === 'Этот email уже зарегистрирован') {
        const newError = validateField('email', email);
        setErrors(prev => ({ ...prev, email: newError }));
      }
    } catch (error) {
      console.error('Ошибка проверки email:', error);
    } finally {
      setEmailChecking(false);
    }
  }, [errors.email, validateField]);

  // Debounce для логина
  useEffect(() => {
    if (loginTimeoutRef.current) clearTimeout(loginTimeoutRef.current);

    if (formData.login.length >= 6 && !errors.login) {
      loginTimeoutRef.current = setTimeout(() => {
        checkLoginExists(formData.login);
      }, 500);
    }

    return () => {
      if (loginTimeoutRef.current) clearTimeout(loginTimeoutRef.current);
    };
  }, [formData.login, errors.login, checkLoginExists]);

  // Debounce для email
  useEffect(() => {
    if (emailTimeoutRef.current) clearTimeout(emailTimeoutRef.current);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (emailRegex.test(formData.email) && !errors.email) {
      emailTimeoutRef.current = setTimeout(() => {
        checkEmailExists(formData.email);
      }, 500);
    }

    return () => {
      if (emailTimeoutRef.current) clearTimeout(emailTimeoutRef.current);
    };
  }, [formData.email, errors.email, checkEmailExists]);

  // Отправка формы
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setServerError('');

    // Валидация всех полей
    const newErrors: Errors = {};
    let isValid = true;

    (Object.keys(formData) as Array<keyof FormData>).forEach(key => {
      const error = validateField(key, formData[key]);
      if (error) {
        newErrors[key] = error;
        isValid = false;
      }
    });

    setErrors(newErrors);
    setTouched({
      secondname: true,
      name: true,
      login: true,
      email: true,
      password: true,
      repeatpassword: true,
      age: true,
      sex: true,
      agree: true
    });

    if (!isValid) {
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: formData.login,
          password: formData.password,
          role: 'driver',
          consent_pd: formData.agree
        })
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.detail || 'Ошибка регистрации');

      localStorage.setItem('token', data.access_token);
      localStorage.setItem('role', data.role);
      router.push('/driver');

    } catch (err: any) {
      setServerError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="min-vh-100 d-flex align-items-center py-5" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
      <Container>
        <Row className="justify-content-center">
          <Col lg={10} xl={8}>
            <Card className="shadow-lg border-0 rounded-4">
              <Card.Body className="p-4 p-md-5">
                {/* Header */}
                <div className="d-flex justify-content-between align-items-center mb-4">
                  <div style={{ width: '100px' }}></div>
                  <h2 className="text-center m-0">
                    <i className="fas fa-user-plus me-2" style={{ color: '#667eea' }}></i>
                    Зарегистрироваться
                  </h2>
                  <Link href="/login" className="btn btn-outline-secondary btn-sm rounded-3">
                    <i className="fas fa-arrow-left me-2"></i>Назад
                  </Link>
                </div>

                {serverError && (
                  <Alert variant="danger" className="mb-4">
                    <i className="fas fa-exclamation-circle me-2"></i>{serverError}
                  </Alert>
                )}

                <Form onSubmit={handleSubmit} noValidate>
                  <Row>
                    {/* Фамилия */}
                    <Col md={6} className="mb-3">
                      <Form.Label className="fw-semibold">
                        <i className="fas fa-user me-2 text-muted"></i>Фамилия
                      </Form.Label>
                      <Form.Control
                        type="text"
                        name="secondname"
                        placeholder="Введите фамилию"
                        value={formData.secondname}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        isInvalid={touched.secondname && !!errors.secondname}
                        isValid={touched.secondname && !errors.secondname && formData.secondname !== ''}
                        className="rounded-3 py-2"
                      />
                      <Form.Control.Feedback type="invalid">
                        {errors.secondname}
                      </Form.Control.Feedback>
                      <Form.Text className="text-muted small">
                        <i className="fas fa-info-circle me-1"></i>Только буквы и дефис, от 2 до 15 символов
                      </Form.Text>
                    </Col>

                    {/* Имя */}
                    <Col md={6} className="mb-3">
                      <Form.Label className="fw-semibold">
                        <i className="fas fa-user me-2 text-muted"></i>Имя
                      </Form.Label>
                      <Form.Control
                        type="text"
                        name="name"
                        placeholder="Введите имя"
                        value={formData.name}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        isInvalid={touched.name && !!errors.name}
                        isValid={touched.name && !errors.name && formData.name !== ''}
                        className="rounded-3 py-2"
                      />
                      <Form.Control.Feedback type="invalid">
                        {errors.name}
                      </Form.Control.Feedback>
                      <Form.Text className="text-muted small">
                        <i className="fas fa-info-circle me-1"></i>Только буквы, от 2 до 15 символов
                      </Form.Text>
                    </Col>

                    {/* Логин */}
                    <Col md={6} className="mb-3">
                      <Form.Label className="fw-semibold">
                        <i className="fas fa-key me-2 text-muted"></i>Логин
                      </Form.Label>
                      <InputGroup>
                        <Form.Control
                          type="text"
                          name="login"
                          placeholder="Введите логин"
                          value={formData.login}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          isInvalid={touched.login && !!errors.login}
                          isValid={touched.login && !errors.login && formData.login !== '' && loginAvailable === true}
                          className="rounded-3 py-2"
                        />
                        {loginChecking && (
                          <InputGroup.Text className="bg-transparent">
                            <div className="spinner-border spinner-border-sm text-muted" role="status">
                              <span className="visually-hidden">Проверка...</span>
                            </div>
                          </InputGroup.Text>
                        )}
                      </InputGroup>
                      <Form.Control.Feedback type="invalid">
                        {errors.login}
                      </Form.Control.Feedback>
                      {touched.login && !errors.login && loginAvailable === true && formData.login !== '' && (
                        <Form.Text className="text-success">
                          <i className="fas fa-check-circle me-1"></i>Логин свободен
                        </Form.Text>
                      )}
                      <Form.Text className="text-muted small">
                        <i className="fas fa-info-circle me-1"></i>Не менее 6 символов (буквы, цифры, _)
                      </Form.Text>
                    </Col>

                    {/* Email */}
                    <Col md={6} className="mb-3">
                      <Form.Label className="fw-semibold">
                        <i className="fas fa-envelope me-2 text-muted"></i>Email
                      </Form.Label>
                      <InputGroup>
                        <Form.Control
                          type="email"
                          name="email"
                          placeholder="example@mail.com"
                          value={formData.email}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          isInvalid={touched.email && !!errors.email}
                          isValid={touched.email && !errors.email && formData.email !== '' && emailAvailable === true}
                          className="rounded-3 py-2"
                        />
                        {emailChecking && (
                          <InputGroup.Text className="bg-transparent">
                            <div className="spinner-border spinner-border-sm text-muted" role="status">
                              <span className="visually-hidden">Проверка...</span>
                            </div>
                          </InputGroup.Text>
                        )}
                      </InputGroup>
                      <Form.Control.Feedback type="invalid">
                        {errors.email}
                      </Form.Control.Feedback>
                      {touched.email && !errors.email && emailAvailable === true && formData.email !== '' && (
                        <Form.Text className="text-success">
                          <i className="fas fa-check-circle me-1"></i>Email свободен
                        </Form.Text>
                      )}
                    </Col>

                    {/* Пароль */}
                    <Col md={6} className="mb-3">
                      <Form.Label className="fw-semibold">
                        <i className="fas fa-lock me-2 text-muted"></i>Пароль
                      </Form.Label>
                      <InputGroup>
                        <Form.Control
                          type={showPassword ? 'text' : 'password'}
                          name="password"
                          placeholder="Введите пароль"
                          value={formData.password}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          isInvalid={touched.password && !!errors.password}
                          isValid={touched.password && !errors.password && formData.password !== ''}
                          className="rounded-3 py-2"
                        />
                        <Button
                          variant="outline-secondary"
                          onClick={() => setShowPassword(!showPassword)}
                          className="border-start-0 rounded-end-3"
                        >
                          <i className={showPassword ? 'fas fa-eye-slash' : 'fas fa-eye'}></i>
                        </Button>
                      </InputGroup>
                      <Form.Control.Feedback type="invalid">
                        {errors.password}
                      </Form.Control.Feedback>
                      <Form.Text className="text-muted small">
                        <i className="fas fa-shield-alt me-1"></i>
                        Не менее 8 символов: заглавные, строчные буквы, цифры, спецсимволы
                      </Form.Text>
                    </Col>

                    {/* Подтверждение пароля */}
                    <Col md={6} className="mb-3">
                      <Form.Label className="fw-semibold">
                        <i className="fas fa-check-circle me-2 text-muted"></i>Подтвердите пароль
                      </Form.Label>
                      <InputGroup>
                        <Form.Control
                          type={showRepeatPassword ? 'text' : 'password'}
                          name="repeatpassword"
                          placeholder="Подтвердите пароль"
                          value={formData.repeatpassword}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          isInvalid={touched.repeatpassword && !!errors.repeatpassword}
                          isValid={touched.repeatpassword && !errors.repeatpassword && formData.repeatpassword !== ''}
                          className="rounded-3 py-2"
                        />
                        <Button
                          variant="outline-secondary"
                          onClick={() => setShowRepeatPassword(!showRepeatPassword)}
                          className="border-start-0 rounded-end-3"
                        >
                          <i className={showRepeatPassword ? 'fas fa-eye-slash' : 'fas fa-eye'}></i>
                        </Button>
                      </InputGroup>
                      <Form.Control.Feedback type="invalid">
                        {errors.repeatpassword}
                      </Form.Control.Feedback>
                    </Col>

                    {/* Возраст */}
                    <Col md={6} className="mb-3">
                      <Form.Label className="fw-semibold">
                        <i className="fas fa-calendar-alt me-2 text-muted"></i>Возраст
                      </Form.Label>
                      <Form.Select
                        name="age"
                        value={formData.age}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        isInvalid={touched.age && !!errors.age}
                        isValid={touched.age && !errors.age && formData.age !== ''}
                        className="rounded-3 py-2"
                      >
                        <option value="">Выберите возраст</option>
                        <option value="Da">Мне есть 18 лет</option>
                        <option value="Net">Мне меньше 18 лет</option>
                      </Form.Select>
                      <Form.Control.Feedback type="invalid">
                        {errors.age}
                      </Form.Control.Feedback>
                    </Col>

                    {/* Пол */}
                    <Col md={6} className="mb-3">
                      <Form.Label className="fw-semibold d-block">
                        <i className="fas fa-venus-mars me-2 text-muted"></i>Пол
                      </Form.Label>
                      <div className="d-flex gap-4">
                        <Form.Check
                          type="radio"
                          id="sexMale"
                          name="sex"
                          value="Male"
                          label={<><i className="fas fa-mars me-1"></i>Мужской</>}
                          checked={formData.sex === 'Male'}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          isInvalid={touched.sex && !!errors.sex}
                          className="me-3"
                        />
                        <Form.Check
                          type="radio"
                          id="sexFemale"
                          name="sex"
                          value="Female"
                          label={<><i className="fas fa-venus me-1"></i>Женский</>}
                          checked={formData.sex === 'Female'}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          isInvalid={touched.sex && !!errors.sex}
                        />
                      </div>
                      {touched.sex && errors.sex && (
                        <div className="text-danger small mt-1">
                          <i className="fas fa-exclamation-circle me-1"></i>{errors.sex}
                        </div>
                      )}
                    </Col>
                  </Row>

                  {/* Соглашение */}
                  <div className="d-flex justify-content-center mb-4 mt-3">
                    <Form.Check
                      type="checkbox"
                      id="agree"
                      name="agree"
                      label={
                        <span>
                          Я принимаю <a href="#" className="text-decoration-none">Лицензионное соглашение</a>
                        </span>
                      }
                      checked={formData.agree}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      isInvalid={touched.agree && !!errors.agree}
                    />
                  </div>
                  {touched.agree && errors.agree && (
                    <div className="text-danger text-center small mb-3">
                      <i className="fas fa-exclamation-circle me-1"></i>{errors.agree}
                    </div>
                  )}

                  {/* Кнопка регистрации */}
                  <div className="d-flex justify-content-center">
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      disabled={loading}
                      className="px-5 py-2 rounded-3"
                      style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', border: 'none' }}
                    >
                      {loading ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                          Регистрация...
                        </>
                      ) : (
                        <>
                          <i className="fas fa-user-plus me-2"></i>Зарегистрироваться
                        </>
                      )}
                    </Button>
                  </div>
                </Form>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    </section>
  );
}