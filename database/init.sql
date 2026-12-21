-- ============================================================
-- УМНАЯ ПАРКОВКА
-- PostgreSQL 15
-- ============================================================

\set ON_ERROR_STOP on
\getenv demo_password DEMO_PASSWORD

BEGIN;

-- Расширение для хеширования паролей
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Расширение для предотвращения двойного бронирования
CREATE EXTENSION IF NOT EXISTS btree_gist;


-- ============================================================
-- 1. ТИПЫ ДАННЫХ
-- ============================================================

-- Роли пользователей
CREATE TYPE user_role AS ENUM (
    'driver',
    'guard',
    'admin',
    'owner',
    'city',
    'system_admin'
);

-- Статусы парковочных мест
CREATE TYPE parking_spot_status AS ENUM (
    'free',
    'booked',
    'occupied',
    'inactive'
);

-- Статусы бронирований
CREATE TYPE booking_status AS ENUM (
    'pending_payment',
    'confirmed',
    'parked',
    'completed',
    'cancelled',
    'expired'
);


-- ============================================================
-- 2. ПОЛЬЗОВАТЕЛИ
-- ============================================================

CREATE TABLE users (
    id SERIAL PRIMARY KEY,

    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,

    phone VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE,

    hashed_password VARCHAR(255) NOT NULL,

    role user_role NOT NULL DEFAULT 'driver',

    vehicle_number VARCHAR(20),

    balance NUMERIC(12, 2) DEFAULT 0,

    is_blocked BOOLEAN DEFAULT FALSE,
    consent_pd BOOLEAN DEFAULT FALSE,

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);


-- ============================================================
-- 3. ПАРКОВКИ
-- ============================================================

CREATE TABLE parkings (
    id SERIAL PRIMARY KEY,

    name VARCHAR(200) NOT NULL,
    address VARCHAR(300) NOT NULL,

    owner_id INTEGER NOT NULL REFERENCES users(id),

    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,

    is_active BOOLEAN DEFAULT TRUE,

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);


-- ============================================================
-- 4. СОТРУДНИКИ ПАРКОВОК
-- ============================================================

CREATE TABLE parking_employees (
    id SERIAL PRIMARY KEY,

    parking_id INTEGER NOT NULL REFERENCES parkings(id),
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);


-- ============================================================
-- 5. ПАРКОВОЧНЫЕ МЕСТА
-- ============================================================

CREATE TABLE parking_spots (
    id SERIAL PRIMARY KEY,

    parking_id INTEGER NOT NULL REFERENCES parkings(id),

    spot_number VARCHAR(20) NOT NULL,
    zone VARCHAR(20),

    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,

    width DOUBLE PRECISION NOT NULL CHECK (width > 0),
    height DOUBLE PRECISION NOT NULL CHECK (height > 0),

    status parking_spot_status NOT NULL DEFAULT 'free',

    price_per_hour NUMERIC(10, 2) NOT NULL DEFAULT 100.00
        CHECK (price_per_hour >= 0),

    inactive_reason VARCHAR(200),

    last_updated TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (parking_id, spot_number)
);


-- ============================================================
-- 6. БРОНИРОВАНИЯ
-- ============================================================

CREATE TABLE bookings (
    id SERIAL PRIMARY KEY,

    spot_id INTEGER NOT NULL REFERENCES parking_spots(id),
    user_id INTEGER NOT NULL REFERENCES users(id),

    vehicle_number VARCHAR(20) NOT NULL,

    -- Запланированное время парковки
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,

    -- Фактическое время въезда и выезда
    entered_at TIMESTAMPTZ,
    exited_at TIMESTAMPTZ,

    -- Срок ожидания оплаты
    payment_expires_at TIMESTAMPTZ,

    -- Зафиксированный тариф и стоимость
    price_per_hour NUMERIC(10, 2) NOT NULL,
    total_amount NUMERIC(10, 2) NOT NULL,

    status booking_status NOT NULL DEFAULT 'pending_payment',

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,

    CHECK (end_time > start_time),
    CHECK (price_per_hour >= 0),
    CHECK (total_amount >= 0),

    -- Запрет двух бронирований одного места
    -- на пересекающиеся интервалы времени
    EXCLUDE USING gist (
        spot_id WITH =,
        tstzrange(start_time, end_time, '[)') WITH &&
    )
    WHERE (
        status IN ('pending_payment', 'confirmed', 'parked')
    )
);


-- ============================================================
-- 7. ТРАНЗАКЦИИ
-- ============================================================

CREATE TABLE transactions (
    id SERIAL PRIMARY KEY,

    booking_id INTEGER NOT NULL REFERENCES bookings(id),

    amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),

    -- payment - оплата, refund - возврат
    type VARCHAR(20) NOT NULL DEFAULT 'payment'
        CHECK (type IN ('payment', 'refund')),

    -- pending, succeeded, failed
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'succeeded', 'failed')),

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);


-- ============================================================
-- 8. НАРУШЕНИЯ
-- ============================================================

CREATE TABLE violations (
    id SERIAL PRIMARY KEY,

    spot_id INTEGER NOT NULL REFERENCES parking_spots(id),

    -- Кто сообщил о нарушении
    reporter_id INTEGER REFERENCES users(id),

    -- Кто обработал нарушение
    admin_id INTEGER REFERENCES users(id),

    detected_plate VARCHAR(20),
    booked_plate VARCHAR(20),

    description TEXT,
    photo_url VARCHAR(500),

    guard_action VARCHAR(100),

    resolved BOOLEAN NOT NULL DEFAULT FALSE,

    timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE recognition_tasks (
    id SERIAL PRIMARY KEY,

    spot_id INTEGER NOT NULL REFERENCES parking_spots(id),
    created_by INTEGER NOT NULL REFERENCES users(id),

    photo_path VARCHAR(500) NOT NULL,

    -- pending — в очереди, done — распознано, failed — ошибка
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'done', 'failed')),

    plate VARCHAR(20),
    confidence NUMERIC(4, 3),
    raw_text TEXT,
    error TEXT,

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ
);


-- ============================================================
-- 9. ТЕСТОВЫЕ ПОЛЬЗОВАТЕЛИ
-- ============================================================

-- Первые пять номеров телефонов и ролей взяты из логов.
-- Пароль берется из переменной DEMO_PASSWORD.

INSERT INTO users (
    first_name,
    last_name,
    phone,
    hashed_password,
    role,
    vehicle_number,
    consent_pd
)
VALUES
    (
        'Иван', 'Иванов', '+79123456789',
        crypt(:'demo_password', gen_salt('bf', 12)),
        'driver', 'А123ВС44', TRUE
    ),
    (
        'Алексей', 'Смирнов', '+79998887766',
        crypt(:'demo_password', gen_salt('bf', 12)),
        'guard', NULL, TRUE
    ),
    (
        'Андрей', 'Петров', '+79551112233',
        crypt(:'demo_password', gen_salt('bf', 12)),
        'admin', NULL, TRUE
    ),
    (
        'Сергей', 'Соколов', '+79774445566',
        crypt(:'demo_password', gen_salt('bf', 12)),
        'owner', NULL, TRUE
    ),
    (
        'Анна', 'Кузнецова', '+79223334455',
        crypt(:'demo_password', gen_salt('bf', 12)),
        'city', NULL, TRUE
    ),
    (
        'Системный', 'Администратор', '+79000000001',
        crypt(:'demo_password', gen_salt('bf', 12)),
        'system_admin', NULL, TRUE
    ),
    (
        'Михаил', 'Волков', '+79000000002',
        crypt(:'demo_password', gen_salt('bf', 12)),
        'driver', 'В456ЕК44', TRUE
    ),
    (
        'Дмитрий', 'Морозов', '+79000000003',
        crypt(:'demo_password', gen_salt('bf', 12)),
        'driver', 'М789ОР44', TRUE
    );


-- ============================================================
-- 10. ТЕСТОВАЯ ПАРКОВКА
-- ============================================================

INSERT INTO parkings (
    name,
    address,
    owner_id,
    lat,
    lng
)
VALUES (
    'Центральная парковка',
    'г. Кострома',
    4,
    57.761023,
    40.937144
);


-- ============================================================
-- 11. НАЗНАЧЕНИЕ СОТРУДНИКОВ
-- ============================================================

INSERT INTO parking_employees (parking_id, user_id)
VALUES
    (1, 2), -- Охранник
    (1, 3); -- Администратор


-- ============================================================
-- 12. ПАРКОВОЧНЫЕ МЕСТА
-- Размеры, цены и статусы — из логов.
-- Координаты перенесены в Кострому со сдвигом.
-- ============================================================

INSERT INTO parking_spots (
    parking_id,
    spot_number,
    zone,
    lat,
    lng,
    width,
    height,
    price_per_hour,
    status
)
VALUES
    (1, 'A-01', 'A', 57.760767, 40.936917, 4.5, 2.5, 150, 'free'),
    (1, 'A-02', 'A', 57.761023, 40.937194, 4.5, 2.5, 150, 'free'),
    (1, 'A-03', 'A', 57.761323, 40.937394, 4.5, 2.5, 150, 'occupied'),
    (1, 'A-04', 'A', 57.760623, 40.936694, 4.5, 2.5, 150, 'booked'),
    (1, 'A-05', 'A', 57.761423, 40.937494, 5.0, 3.0, 200, 'free'),
    (1, 'B-01', 'B', 57.761523, 40.937694, 5.0, 3.0, 200, 'inactive'),
    (1, 'B-02', 'B', 57.760823, 40.936994, 4.0, 2.0, 100, 'free'),
    (1, 'B-03', 'B', 57.761123, 40.937294, 4.5, 2.5, 150, 'free'),
    (1, 'B-04', 'B', 57.760573, 40.936644, 6.0, 3.5, 250, 'free'),
    (1, 'B-05', 'B', 57.761473, 40.937594, 4.5, 2.5, 150, 'occupied');


UPDATE parking_spots
SET inactive_reason = 'Ремонт парковочного места'
WHERE id = 6;


-- ============================================================
-- 13. ТЕСТОВЫЕ БРОНИРОВАНИЯ
-- ============================================================

INSERT INTO bookings (
    spot_id,
    user_id,
    vehicle_number,
    start_time,
    end_time,
    entered_at,
    exited_at,
    price_per_hour,
    total_amount,
    status
)
VALUES
    -- Занятое место A-03
    (
        3, 7, 'В456ЕК44',
        NOW() - INTERVAL '1 hour',
        NOW() + INTERVAL '2 hours',
        NOW() - INTERVAL '55 minutes',
        NULL,
        150, 450, 'parked'
    ),

    -- Забронированное место A-04
    (
        4, 1, 'А123ВС44',
        NOW(),
        NOW() + INTERVAL '2 hours',
        NULL,
        NULL,
        150, 300, 'confirmed'
    ),

    -- Занятое место B-05
    (
        10, 8, 'М789ОР44',
        NOW() - INTERVAL '1 hour',
        NOW() + INTERVAL '1 hour',
        NOW() - INTERVAL '50 minutes',
        NULL,
        150, 300, 'parked'
    ),

    -- Завершенное бронирование за вчера
    (
        1, 1, 'А123ВС44',
        NOW() - INTERVAL '26 hours',
        NOW() - INTERVAL '24 hours',
        NOW() - INTERVAL '26 hours',
        NOW() - INTERVAL '24 hours',
        150, 300, 'completed'
    ),

    -- Завершенное бронирование два дня назад
    (
        5, 7, 'В456ЕК44',
        NOW() - INTERVAL '51 hours',
        NOW() - INTERVAL '48 hours',
        NOW() - INTERVAL '51 hours',
        NOW() - INTERVAL '48 hours',
        200, 600, 'completed'
    ),

    -- Завершенное бронирование три дня назад
    (
        9, 8, 'М789ОР44',
        NOW() - INTERVAL '74 hours',
        NOW() - INTERVAL '72 hours',
        NOW() - INTERVAL '74 hours',
        NOW() - INTERVAL '72 hours',
        250, 500, 'completed'
    );


-- Даты создания для истории бронирований
UPDATE bookings
SET created_at = start_time - INTERVAL '30 minutes';


-- ============================================================
-- 14. ТЕСТОВЫЕ ТРАНЗАКЦИИ
-- ============================================================

INSERT INTO transactions (
    booking_id,
    amount,
    type,
    status,
    created_at
)
VALUES
    (1, 450, 'payment', 'succeeded', NOW() - INTERVAL '1 hour'),
    (2, 300, 'payment', 'succeeded', NOW() - INTERVAL '10 minutes'),
    (3, 300, 'payment', 'succeeded', NOW() - INTERVAL '1 hour'),
    (4, 300, 'payment', 'succeeded', NOW() - INTERVAL '26 hours'),
    (5, 600, 'payment', 'succeeded', NOW() - INTERVAL '51 hours'),
    (6, 500, 'payment', 'succeeded', NOW() - INTERVAL '74 hours');


-- ============================================================
-- 15. ТЕСТОВЫЕ НАРУШЕНИЯ
-- ============================================================

INSERT INTO violations (
    spot_id,
    reporter_id,
    admin_id,
    detected_plate,
    booked_plate,
    description,
    guard_action,
    resolved
)
VALUES
    (
        4, 1, NULL,
        'Е555КХ44', 'А123ВС44',
        'Забронированное место занято другим автомобилем',
        NULL, FALSE
    ),
    (
        6, 2, NULL,
        'Н777АА44', NULL,
        'Автомобиль находится на закрытом парковочном месте',
        NULL, FALSE
    ),
    (
        1, 7, 3,
        'К321МР44', NULL,
        'Автомобиль занимает два парковочных места',
        'Водителю вынесено предупреждение', TRUE
    );


-- ============================================================
-- 16. СТАТИСТИКА ЗАГРУЖЕННОСТИ
-- ============================================================

CREATE VIEW parking_occupancy_stats AS
SELECT
    p.id AS parking_id,
    p.name AS parking_name,

    COUNT(s.id) AS total_spots,

    COUNT(s.id) FILTER (WHERE s.status = 'free') AS free_spots,
    COUNT(s.id) FILTER (WHERE s.status = 'booked') AS booked_spots,
    COUNT(s.id) FILTER (WHERE s.status = 'occupied') AS occupied_spots,
    COUNT(s.id) FILTER (WHERE s.status = 'inactive') AS inactive_spots

FROM parkings p

LEFT JOIN parking_spots s
    ON p.id = s.parking_id

GROUP BY p.id, p.name;


-- ============================================================
-- 17. СТАТИСТИКА ВЫРУЧКИ
-- Кострома живет по московскому времени
-- ============================================================

CREATE VIEW revenue_stats AS
SELECT
    s.parking_id,

    DATE(t.created_at AT TIME ZONE 'Europe/Moscow') AS date,

    COUNT(*) FILTER (WHERE t.type = 'payment') AS bookings,

    SUM(
        CASE
            WHEN t.type = 'payment' THEN t.amount
            WHEN t.type = 'refund' THEN -t.amount
        END
    ) AS revenue

FROM transactions t

JOIN bookings b
    ON t.booking_id = b.id

JOIN parking_spots s
    ON b.spot_id = s.id

WHERE t.status = 'succeeded'

GROUP BY
    s.parking_id,
    DATE(t.created_at AT TIME ZONE 'Europe/Moscow');


-- ============================================================
-- 18. ЗАВЕРШЕНИЕ ИНИЦИАЛИЗАЦИИ
-- ============================================================

COMMIT;

SELECT 'База данных Smart Parking успешно создана!' AS result;
