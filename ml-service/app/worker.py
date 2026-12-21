"""
ML-сервис распознавания автомобильных номеров (ЛР № 5).

Получает фото из очереди recognition.requested,
распознаёт номер (EasyOCR) и отправляет результат
в очередь recognition.completed.
"""

import json
import logging
import os
import re
import time

import cv2
import easyocr
import numpy as np
import pika

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("ml_service")

RABBITMQ_URL = os.environ["RABBITMQ_URL"]
REQUEST_QUEUE = os.getenv("REQUEST_QUEUE", "recognition.requested")
RESULT_QUEUE = os.getenv("RESULT_QUEUE", "recognition.completed")
MODEL_DIR = os.getenv("MODEL_DIR", "/models")

# Большие фото уменьшаем: быстрее и меньше памяти
MAX_WIDTH = 1600


# ============================================================
# Формат российского номера: А123ВС44 / А123ВС777
# ============================================================

CYR = "АВЕКМНОРСТУХ"
LAT = "ABEKMHOPCTYX"
LAT_TO_CYR = str.maketrans(LAT, CYR)
ALLOWLIST = "0123456789" + CYR + LAT

# Позиции букв: А 1 2 3 В С 4 4
LETTER_POSITIONS = {0, 4, 5}
# Частые ошибки OCR: цифра вместо буквы и наоборот
TO_LETTER = {"0": "О", "8": "В"}
TO_DIGIT = {"О": "0", "В": "8"}

PLATE_RE = re.compile(rf"[{CYR}]\d{{3}}[{CYR}]{{2}}\d{{2,3}}")


def normalize(text: str) -> str:
    """Верхний регистр, латиница -> кириллица, только допустимые символы."""
    text = text.upper().translate(LAT_TO_CYR)
    return "".join(ch for ch in text if ch.isdigit() or ch in CYR)


def fix_candidate(text: str) -> str:
    """Исправление 0/О и 8/В с учётом позиции символа."""
    return "".join(
        TO_LETTER.get(ch, ch) if i in LETTER_POSITIONS else TO_DIGIT.get(ch, ch)
        for i, ch in enumerate(text)
    )


def find_plate(text: str) -> str | None:
    """Ищет номер в строке скользящим окном длиной 9 и 8 символов."""
    for length in (9, 8):
        for start in range(0, len(text) - length + 1):
            candidate = fix_candidate(text[start:start + length])
            if PLATE_RE.fullmatch(candidate):
                return candidate
    return None


# ============================================================
# Распознавание
# ============================================================

logger.info("Загрузка моделей EasyOCR (при первом запуске — скачивание)...")
reader = easyocr.Reader(["ru", "en"], gpu=False, model_storage_directory=MODEL_DIR, verbose=False)
logger.info("Модели загружены")


def recognize(image_bytes: bytes) -> tuple[str | None, float, str]:
    image = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Файл не является изображением")

    height, width = image.shape[:2]
    if width > MAX_WIDTH:
        image = cv2.resize(image, (MAX_WIDTH, int(height * MAX_WIDTH / width)))

    results = reader.readtext(image, allowlist=ALLOWLIST, detail=1, paragraph=False)

    fragments = [(normalize(text), prob) for _, text, prob in results]
    fragments = [(text, prob) for text, prob in fragments if text]
    raw_text = " ".join(text for text, _ in fragments)

    # Сначала ищем номер в отдельных фрагментах, затем в склейке
    # (номер и регион часто распознаются отдельными блоками)
    plate = None
    for text, _ in fragments:
        plate = find_plate(text)
        if plate:
            break
    if plate is None:
        plate = find_plate(raw_text.replace(" ", ""))

    confidence = round(sum(p for _, p in fragments) / len(fragments), 3) if fragments else 0.0
    return plate, confidence, raw_text


# ============================================================
# Работа с очередями
# ============================================================

def handle(channel, method, properties, body: bytes) -> None:
    task_id = (properties.headers or {}).get("task_id")
    started = time.monotonic()

    try:
        plate, confidence, raw_text = recognize(body)
        result = {
            "task_id": task_id,
            "status": "done",
            "plate": plate,
            "confidence": confidence,
            "raw_text": raw_text[:500],
        }
    except Exception as e:
        logger.exception("Ошибка распознавания, задача %s", task_id)
        result = {"task_id": task_id, "status": "failed", "error": str(e)[:300]}

    channel.basic_publish(
        exchange="",
        routing_key=RESULT_QUEUE,
        body=json.dumps(result, ensure_ascii=False).encode("utf-8"),
        properties=pika.BasicProperties(
            content_type="application/json",
            delivery_mode=pika.DeliveryMode.Persistent,
        ),
    )

    # Подтверждаем только после отправки результата:
    # если сервис упадёт раньше, фото вернётся в очередь (ЛР № 5)
    channel.basic_ack(delivery_tag=method.delivery_tag)

    logger.info(
        "Задача %s: %s, номер %s, %.1f сек",
        task_id, result["status"], result.get("plate"), time.monotonic() - started,
    )


def main() -> None:
    params = pika.URLParameters(RABBITMQ_URL)
    # Распознавание может занять время — увеличиваем heartbeat
    params.heartbeat = 600

    while True:
        try:
            connection = pika.BlockingConnection(params)
            channel = connection.channel()
            channel.queue_declare(queue=REQUEST_QUEUE, durable=True)
            channel.queue_declare(queue=RESULT_QUEUE, durable=True)

            # Брать по одному фото: остальные ждут в очереди
            channel.basic_qos(prefetch_count=1)
            channel.basic_consume(queue=REQUEST_QUEUE, on_message_callback=handle)

            logger.info("Ожидание фото в очереди %s", REQUEST_QUEUE)
            channel.start_consuming()
        except pika.exceptions.AMQPConnectionError:
            logger.warning("RabbitMQ недоступен, повтор через 5 секунд")
            time.sleep(5)


if __name__ == "__main__":
    main()
