'use client';
import { useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Container,
  Row,
  Col,
  Card,
  Form,
  Button,
  Alert,
} from 'react-bootstrap';

const API_URL = '/api';

// ========== ТИПЫ ==========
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

type Errors = Partial<Record<keyof FormData, string>>;

// ========== КОМПОНЕНТ ОБЫЧНОГО ПОЛЯ ==========
interface FormFieldProps {
  label: string;
  name: keyof FormData;
  type?: string;
  placeholder?: string;
  value: string;
  error?: string;
  isValid?: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  helpText?: ReactNode;
  successMessage?: ReactNode;
  required?: boolean;
}

function FormField({
  label,
  name,
  type = 'text',
  placeholder,
  value,
  error,
  isValid,
  onChange,
  helpText,
  successMessage,
  required = true,
}: FormFieldProps) {
  // Показываем ошибку если есть ошибка И поле не пустое
  const showError = !!error && value !== '';
  const showValid = isValid === true && value !== '' && !error;

  return (
    <Form.Group className="mb-3">
      <Form.Label className="fw-semibold">
        {label} {required && <span className="text-danger">*</span>}
      </Form.Label>
      <Form.Control
        type={type}
        name={name}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        isInvalid={showError}
        isValid={showValid}
        className="rounded-3 py-2"
      />
      {showError && (
        <div className="text-danger small mt-1">
          <i className="fas fa-exclamation-circle me-1"></i> {error}
        </div>
      )}
      {showValid && successMessage && (
        <Form.Text className="text-success d-block">
          <i className="fas fa-check-circle me-1"></i> {successMessage}
        </Form.Text>
      )}
      {!showError && !showValid && helpText && (
        <Form.Text className="text-muted small d-block">{helpText}</Form.Text>
      )}
    </Form.Group>
  );
}

// ========== КОМПОНЕНТ ПОЛЯ ПАРОЛЯ ==========
interface PasswordFieldProps {
  label: string;
  name: keyof FormData;
  placeholder: string;
  value: string;
  error?: string;
  isValid?: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  helpText?: ReactNode;
  successMessage?: ReactNode;
}

function PasswordField({
  label,
  name,
  placeholder,
  value,
  error,
  isValid,
  onChange,
  helpText,
  successMessage,
}: PasswordFieldProps) {
  const [show, setShow] = useState(false);
  const showError = !!error && value !== '';
  const showValid = isValid === true && value !== '' && !error;

  return (
    <Form.Group className="mb-3">
      <Form.Label className="fw-semibold">{label}</Form.Label>
      <div className="position-relative">
        <Form.Control
          type={show ? 'text' : 'password'}
          name={name}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          isInvalid={showError}
          isValid={showValid}
          className="rounded-3 py-2 pe-5"
        />
        <i
          className={`position-absolute top-50 end-0 translate-middle-y me-3 ${show ? 'fas fa-eye-slash' : 'fas fa-eye'}`}
          style={{ cursor: 'pointer', zIndex: 10 }}
          onClick={() => setShow(!show)}
        ></i>
      </div>
      {showError && (
        <div className="text-danger small mt-1">
          <i className="fas fa-exclamation-circle me-1"></i> {error}
        </div>
      )}
      {showValid && successMessage && (
        <Form.Text className="text-success d-block">
          <i className="fas fa-check-circle me-1"></i> {successMessage}
        </Form.Text>
      )}
      {!showError && !showValid && helpText && (
        <Form.Text className="text-muted small d-block">{helpText}</Form.Text>
      )}
    </Form.Group>
  );
}

// ========== ОСНОВНОЙ КОМПОНЕНТ ==========
export default function RegisterPage() {
  const router = useRouter();

  const [formData, setFormData] = useState<FormData>({
    secondname: '',
    name: '',
    login: '',
    email: '',
    password: '',
    repeatpassword: '',
    age: '',
    sex: '',
    agree: false,
  });

  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  // Состояния уникальности
  const [loginChecking, setLoginChecking] = useState(false);
  const [loginAvailable, setLoginAvailable] = useState<boolean | null>(null);
  const [emailChecking, setEmailChecking] = useState(false);
  const [emailAvailable, setEmailAvailable] = useState<boolean | null>(null);

  const loginTimeout = useRef<NodeJS.Timeout>();
  const emailTimeout = useRef<NodeJS.Timeout>();

  // Валидация одного поля
  const validateField = useCallback(
    (name: keyof FormData, value: any): string => {
      switch (name) {
        case 'secondname': {
          const v = value.trim();
          if (!v) return 'Фамилия не может быть пустой';
          if (v.length < 2) return 'Минимум 2 символа';
          if (v.length > 15) return 'Максимум 15 символов';
          if (!/^[a-zA-Zа-яА-ЯёЁ-]+$/.test(v)) return 'Только буквы и дефис';
          return '';
        }
        case 'name': {
          const v = value.trim();
          if (!v) return 'Имя не может быть пустым';
          if (v.length < 2) return 'Минимум 2 символа';
          if (v.length > 15) return 'Максимум 15 символов';
          if (!/^[a-zA-Zа-яА-ЯёЁ\s-]+$/.test(v))
            return 'Только буквы, пробелы и дефис';
          return '';
        }
        case 'login': {
          const v = value.trim();
          if (!v) return 'Логин не может быть пустым';
          if (v.length < 6) return 'Минимум 6 символов';
          if (v.length > 20) return 'Максимум 20 символов';
          if (!/^[a-zA-Zа-яА-Я0-9_]+$/.test(v))
            return 'Только буквы, цифры и _';
          return '';
        }
        case 'email': {
          const v = value.trim();
          if (!v) return 'Email не может быть пустым';
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
            return 'Некорректный email';
          return '';
        }
        case 'password': {
          const v = value;
          if (!v) return 'Пароль не может быть пустым';
          if (v.length < 8) return 'Минимум 8 символов';
          if (!/(?=.*[a-z])/.test(v)) return 'Добавьте строчную букву (a-z)';
          if (!/(?=.*[A-Z])/.test(v)) return 'Добавьте заглавную букву (A-Z)';
          if (!/(?=.*\d)/.test(v)) return 'Добавьте цифру (0-9)';
          if (!/(?=.*[@$!%*?&_=+-])/.test(v))
            return 'Добавьте спецсимвол (@$!%*?&_-)';
          return '';
        }
        case 'repeatpassword': {
          if (!value) return 'Подтвердите пароль';
          if (value !== formData.password) return 'Пароли не совпадают';
          return '';
        }
        case 'age':
          return value ? '' : 'Выберите возраст';
        case 'sex':
          return value ? '' : 'Выберите пол';
        case 'agree':
          return value ? '' : 'Необходимо принять соглашение';
        default:
          return '';
      }
    },
    [formData.password]
  );

  // Обновление поля и мгновенная валидация
  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    const newValue =
      type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;
    setFormData((prev) => ({ ...prev, [name]: newValue }));
    const error = validateField(name as keyof FormData, newValue);
    setErrors((prev) => ({ ...prev, [name]: error }));
  };

  // Уникальность логина
  const checkLogin = useCallback(async (login: string) => {
    if (login.length < 6) return;
    setLoginChecking(true);
    try {
      const res = await fetch(
        `${API_URL}/auth/check-login?login=${encodeURIComponent(login)}`
      );
      const data = await res.json();
      const available = !data.exists;
      setLoginAvailable(available);
      if (!available) {
        setErrors((prev) => ({ ...prev, login: 'Этот логин уже занят' }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoginChecking(false);
    }
  }, []);

  // Уникальность email
  const checkEmail = useCallback(async (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) return;
    setEmailChecking(true);
    try {
      const res = await fetch(
        `${API_URL}/auth/check-email?email=${encodeURIComponent(email)}`
      );
      const data = await res.json();
      const available = !data.exists;
      setEmailAvailable(available);
      if (!available) {
        setErrors((prev) => ({
          ...prev,
          email: 'Этот email уже зарегистрирован',
        }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setEmailChecking(false);
    }
  }, []);

  // Debounce для логина
  useEffect(() => {
    if (loginTimeout.current) clearTimeout(loginTimeout.current);
    if (formData.login.length >= 6 && !errors.login) {
      loginTimeout.current = setTimeout(() => checkLogin(formData.login), 500);
    }
  }, [formData.login, errors.login, checkLogin]);

  // Debounce для email
  useEffect(() => {
    if (emailTimeout.current) clearTimeout(emailTimeout.current);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (emailRegex.test(formData.email) && !errors.email) {
      emailTimeout.current = setTimeout(() => checkEmail(formData.email), 500);
    }
  }, [formData.email, errors.email, checkEmail]);

  // Получить статус поля (ошибка или валидно)
  const getFieldStatus = (name: keyof FormData) => {
    const error = errors[name];
    const value = formData[name];
    const hasValue = value !== '' && value !== false;

    if (name === 'login') {
      return {
        error: error,
        isValid: !error && hasValue && loginAvailable === true,
      };
    }
    if (name === 'email') {
      return {
        error: error,
        isValid: !error && hasValue && emailAvailable === true,
      };
    }
    return {
      error: error,
      isValid: !error && hasValue,
    };
  };

  // Отправка формы
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setServerError('');

    // Валидация...
    const newErrors: Errors = {};
    (Object.keys(formData) as Array<keyof FormData>).forEach((key) => {
      const err = validateField(key, formData[key]);
      if (err) newErrors[key] = err;
    });
    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      setLoading(false);
      const firstErrorField = Object.keys(newErrors)[0];
      const element = document.querySelector(`[name="${firstErrorField}"]`);
      if (element)
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (loginAvailable === false || emailAvailable === false) {
      setServerError('Логин или email уже заняты');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // ← ВАЖНО: для получения cookie
        body: JSON.stringify({
          phone: formData.login,
          email: formData.email,
          password: formData.password,
          role: 'driver',
          consent_pd: formData.agree,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Ошибка регистрации');

      // Сохраняем роль (токен уже в cookie)
      localStorage.setItem('role', data.role);

      // Перенаправляем на страницу водителя
      router.push('/driver');
    } catch (err: any) {
      setServerError(err.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <section
      className="min-vh-100 d-flex align-items-center py-5"
      style={{
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      }}
    >
      <Container>
        <Row className="justify-content-center">
          <Col lg={10} xl={8}>
            <Card className="shadow-lg border-0 rounded-4">
              <Card.Body className="p-4 p-md-5">
                <div className="d-flex justify-content-between align-items-center mb-4">
                  <div style={{ width: '100px' }}></div>
                  <h2 className="text-center m-0">
                    <i
                      className="fas fa-user-plus me-2"
                      style={{ color: '#667eea' }}
                    ></i>
                    Зарегистрироваться
                  </h2>
                  <Link
                    href="/login"
                    className="btn btn-outline-secondary btn-sm rounded-3"
                  >
                    <i className="fas fa-arrow-left me-2"></i>Назад
                  </Link>
                </div>

                {serverError && (
                  <Alert variant="danger" className="mb-4">
                    <i className="fas fa-exclamation-circle me-2"></i>
                    {serverError}
                  </Alert>
                )}

                <Form onSubmit={handleSubmit} noValidate>
                  <Row>
                    <Col md={6}>
                      <FormField
                        label="Фамилия"
                        name="secondname"
                        placeholder="Введите фамилию"
                        value={formData.secondname}
                        error={getFieldStatus('secondname').error}
                        isValid={getFieldStatus('secondname').isValid}
                        onChange={handleChange}
                        helpText="Только буквы и дефис, 2–15 символов"
                        successMessage="✓"
                      />
                    </Col>
                    <Col md={6}>
                      <FormField
                        label="Имя"
                        name="name"
                        placeholder="Введите имя"
                        value={formData.name}
                        error={getFieldStatus('name').error}
                        isValid={getFieldStatus('name').isValid}
                        onChange={handleChange}
                        helpText="Только буквы, 2–15 символов"
                        successMessage="✓"
                      />
                    </Col>
                  </Row>

                  <Row>
                    <Col md={6}>
                      <FormField
                        label="Логин"
                        name="login"
                        placeholder="Введите логин"
                        value={formData.login}
                        error={getFieldStatus('login').error}
                        isValid={getFieldStatus('login').isValid}
                        onChange={handleChange}
                        helpText="Не менее 6 символов (буквы, цифры, _)"
                        successMessage={
                          loginChecking ? (
                            <i className="fas fa-spinner fa-spin me-1"></i>
                          ) : (
                            '✓ Логин свободен'
                          )
                        }
                      />
                    </Col>
                    <Col md={6}>
                      <FormField
                        label="Email"
                        name="email"
                        type="email"
                        placeholder="example@mail.com"
                        value={formData.email}
                        error={getFieldStatus('email').error}
                        isValid={getFieldStatus('email').isValid}
                        onChange={handleChange}
                        helpText="Введите корректный email"
                        successMessage={
                          emailChecking ? (
                            <i className="fas fa-spinner fa-spin me-1"></i>
                          ) : (
                            '✓ Email свободен'
                          )
                        }
                      />
                    </Col>
                  </Row>

                  <Row>
                    <Col md={6}>
                      <PasswordField
                        label="Пароль"
                        name="password"
                        placeholder="Введите пароль"
                        value={formData.password}
                        error={getFieldStatus('password').error}
                        isValid={getFieldStatus('password').isValid}
                        onChange={handleChange}
                        helpText="Не менее 8 символов: заглавные, строчные, цифры, спецсимволы"
                        successMessage="✓ Пароль надёжный"
                      />
                    </Col>
                    <Col md={6}>
                      <PasswordField
                        label="Подтверждение пароля"
                        name="repeatpassword"
                        placeholder="Повторите пароль"
                        value={formData.repeatpassword}
                        error={getFieldStatus('repeatpassword').error}
                        isValid={getFieldStatus('repeatpassword').isValid}
                        onChange={handleChange}
                        successMessage="✓ Пароли совпадают"
                      />
                    </Col>
                  </Row>

                  <Row>
                    <Col md={6}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-semibold">Возраст</Form.Label>
                        <Form.Select
                          name="age"
                          value={formData.age}
                          onChange={handleChange}
                          className="rounded-3 py-2"
                          style={{
                            borderColor:
                              getFieldStatus('age').error && formData.age !== ''
                                ? '#dc3545'
                                : getFieldStatus('age').isValid
                                  ? '#198754'
                                  : '#ced4da',
                          }}
                        >
                          <option value="">Выберите возраст</option>
                          <option value="Da">Мне есть 18 лет</option>
                          <option value="Net">Мне меньше 18 лет</option>
                        </Form.Select>
                        {getFieldStatus('age').error && formData.age !== '' && (
                          <div className="text-danger small mt-1">
                            <i className="fas fa-exclamation-circle me-1"></i>{' '}
                            {getFieldStatus('age').error}
                          </div>
                        )}
                        {getFieldStatus('age').isValid && (
                          <Form.Text className="text-success d-block">
                            <i className="fas fa-check-circle me-1"></i> ✓
                          </Form.Text>
                        )}
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-semibold d-block">
                          Пол
                        </Form.Label>
                        <div className="d-flex gap-4">
                          <Form.Check
                            type="radio"
                            id="sexMale"
                            name="sex"
                            value="Male"
                            label={
                              <>
                                <i className="fas fa-mars me-1"></i> Мужской
                              </>
                            }
                            checked={formData.sex === 'Male'}
                            onChange={handleChange}
                          />
                          <Form.Check
                            type="radio"
                            id="sexFemale"
                            name="sex"
                            value="Female"
                            label={
                              <>
                                <i className="fas fa-venus me-1"></i> Женский
                              </>
                            }
                            checked={formData.sex === 'Female'}
                            onChange={handleChange}
                          />
                        </div>
                        {getFieldStatus('sex').error && formData.sex !== '' && (
                          <div className="text-danger small mt-1">
                            <i className="fas fa-exclamation-circle me-1"></i>{' '}
                            {getFieldStatus('sex').error}
                          </div>
                        )}
                        {getFieldStatus('sex').isValid && (
                          <div className="text-success small mt-1">
                            <i className="fas fa-check-circle me-1"></i> ✓
                          </div>
                        )}
                      </Form.Group>
                    </Col>
                  </Row>

                  <div className="d-flex justify-content-center mb-4 mt-2">
                    <Form.Check
                      type="checkbox"
                      id="agree"
                      name="agree"
                      label="Я принимаю Лицензионное соглашение"
                      checked={formData.agree}
                      onChange={handleChange}
                      isInvalid={
                        !!getFieldStatus('agree').error && !formData.agree
                      }
                    />
                  </div>
                  {getFieldStatus('agree').error && !formData.agree && (
                    <div className="text-danger text-center small mb-3">
                      <i className="fas fa-exclamation-circle me-1"></i>{' '}
                      {getFieldStatus('agree').error}
                    </div>
                  )}

                  <div className="d-flex justify-content-center">
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      disabled={loading}
                      className="px-5 py-2 rounded-3"
                      style={{
                        background:
                          'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                        border: 'none',
                      }}
                    >
                      {loading ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2"></span>
                          Регистрация...
                        </>
                      ) : (
                        <>
                          <i className="fas fa-user-plus me-2"></i>
                          Зарегистрироваться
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
