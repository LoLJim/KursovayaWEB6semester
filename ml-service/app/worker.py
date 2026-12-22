"""
ML-сервис распознавания автомобильных номеров (ЛР № 5).

Получает фото из очереди recognition.requested,
распознаёт номер и отправляет результат в очередь recognition.completed.

Движок задаётся переменной OCR_ENGINE:
  tesseract — работает на любом процессоре (по умолчанию);
  easyocr   — точнее, но требует процессор с AVX.
"""

import json
import logging
import os
import re
import time

import cv2
import numpy as np
import pika

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("ml_service")

RABBITMQ_URL = os.environ["RABBITMQ_URL"]
REQUEST_QUEUE = os.getenv("REQUEST_QUEUE", "recognition.requested")
RESULT_QUEUE = os.getenv("RESULT_QUEUE", "recognition.completed")
MODEL_DIR = os.getenv("MODEL_DIR", "/models")
OCR_ENGINE = os.getenv("OCR_ENGINE", "tesseract")

# Большие фото уменьшаем: быстрее и меньше памяти
MAX_WIDTH = 1280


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


def load_image(image_bytes: bytes) -> np.ndarray:
    image = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Файл не является изображением")

    height, width = image.shape[:2]
    if width > MAX_WIDTH:
        image = cv2.resize(image, (MAX_WIDTH, int(height * MAX_WIDTH / width)))
    return image


# ============================================================
# Движок Tesseract
# ============================================================

# ============================================================
# Движок Tesseract
# ============================================================

# На номерах только буквы, совпадающие по виду с латиницей
PLATE_LATIN = "ABEKMHOPCTYX0123456789"

# Сохранение найденных областей для отладки (пусто — выключено)
DEBUG_DIR = os.getenv("DEBUG_DIR", "")


def regions_by_contours(gray: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Прямоугольные рамки с пропорциями номерного знака."""
    edges = cv2.Canny(cv2.bilateralFilter(gray, 11, 17, 17), 30, 200)
    contours, _ = cv2.findContours(edges, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    return [cv2.boundingRect(c) for c in sorted(contours, key=cv2.contourArea, reverse=True)[:60]]


def regions_by_text(gray: np.ndarray) -> list[tuple[int, int, int, int]]:
    """
    Горизонтальные полосы тёмных символов на светлом фоне —
    так выглядит номер, даже если рамка не видна.
    """
    rect_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (13, 5))
    blackhat = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, rect_kernel)

    grad = cv2.Sobel(blackhat, cv2.CV_32F, 1, 0, ksize=-1)
    grad = np.absolute(grad)
    grad = cv2.normalize(grad, None, 0, 255, cv2.NORM_MINMAX).astype("uint8")

    grad = cv2.GaussianBlur(grad, (5, 5), 0)
    grad = cv2.morphologyEx(grad, cv2.MORPH_CLOSE, rect_kernel)
    _, thresh = cv2.threshold(grad, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    thresh = cv2.dilate(cv2.erode(thresh, None, iterations=2), None, iterations=2)

    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    return [cv2.boundingRect(c) for c in sorted(contours, key=cv2.contourArea, reverse=True)[:20]]


def plate_regions(gray: np.ndarray, limit: int = 8) -> list[np.ndarray]:
    """Области-кандидаты на номер, без повторов."""
    height, width = gray.shape
    image_area = height * width
    regions, boxes = [], []

    for x, y, w, h in regions_by_text(gray) + regions_by_contours(gray):
        if h < 10 or w * h < image_area * 0.001:
            continue
        # Номер целиком ~4.6:1, основная часть без региона ~3.5:1
        if not 2.0 <= w / h <= 7.0:
            continue
        # Та же область уже найдена другим способом
        if any(abs(x - bx) < w * 0.3 and abs(y - by) < h * 0.5 for bx, by, _, _ in boxes):
            continue

        # Небольшой запас по краям: символы не должны касаться границы
        pad_x, pad_y = int(w * 0.05), int(h * 0.15)
        x0, y0 = max(x - pad_x, 0), max(y - pad_y, 0)
        x1, y1 = min(x + w + pad_x, width), min(y + h + pad_y, height)

        boxes.append((x, y, w, h))
        regions.append(gray[y0:y1, x0:x1])
        if len(regions) >= limit:
            break

    return regions


def ocr_variants(gray: np.ndarray) -> list[np.ndarray]:
    """Варианты подготовки области: Tesseract лучше читает крупный текст с полями."""
    scale = 100 / gray.shape[0]
    gray = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    gray = cv2.GaussianBlur(gray, (3, 3), 0)

    _, otsu = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    adaptive = cv2.adaptiveThreshold(
        gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 10
    )

    variants = [otsu, adaptive, gray]
    # Белая рамка вокруг текста
    return [cv2.copyMakeBorder(v, 20, 20, 20, 20, cv2.BORDER_CONSTANT, value=255) for v in variants]


def tesseract_read(image: np.ndarray, psm: int) -> tuple[str, float]:
    import pytesseract

    config = f"--oem 1 --psm {psm} -c tessedit_char_whitelist={PLATE_LATIN}"
    data = pytesseract.image_to_data(
        image, lang="eng", config=config, output_type=pytesseract.Output.DICT
    )

    words = [
        (normalize(text), float(conf))
        for text, conf in zip(data["text"], data["conf"])
        if text.strip() and float(conf) >= 0
    ]
    words = [(text, conf) for text, conf in words if text]

    text = "".join(t for t, _ in words)
    confidence = sum(c for _, c in words) / len(words) / 100 if words else 0.0
    return text, confidence


def save_debug(task_name: str, index: int, image: np.ndarray, text: str) -> None:
    if not DEBUG_DIR:
        return
    os.makedirs(DEBUG_DIR, exist_ok=True)
    cv2.imwrite(os.path.join(DEBUG_DIR, f"{task_name}_{index:02d}.png"), image)
    with open(os.path.join(DEBUG_DIR, f"{task_name}.txt"), "a", encoding="utf-8") as f:
        f.write(f"{index:02d}: {text}\n")


def recognize_tesseract(image_bytes: bytes, task_name: str = "task") -> tuple[str | None, float, str]:
    gray = cv2.cvtColor(load_image(image_bytes), cv2.COLOR_BGR2GRAY)
    seen: list[str] = []
    index = 0

    # 1. Области-кандидаты: одна строка текста (psm 7)
    for region in plate_regions(gray):
        for variant in ocr_variants(region):
            text, confidence = tesseract_read(variant, 7)
            save_debug(task_name, index, variant, text)
            index += 1

            if text and text not in seen:
                seen.append(text)
            plate = find_plate(text)
            if plate:
                return plate, round(confidence, 3), " ".join(seen)

    # 2. Всё фото: разрозненный текст (psm 11)
    text, confidence = tesseract_read(gray, 11)
    save_debug(task_name, index, gray, text)
    if text:
        seen.append(text)
    plate = find_plate(text)

    return plate, round(confidence, 3) if plate else 0.0, " ".join(seen)



# ============================================================
# Движок EasyOCR (нужен процессор с AVX)
# ============================================================

reader = None

if OCR_ENGINE == "easyocr":
    import easyocr
    import torch

    torch.set_num_threads(int(os.getenv("TORCH_THREADS", "2")))
    logger.info("Загрузка моделей EasyOCR (при первом запуске — скачивание)...")
    reader = easyocr.Reader(["ru", "en"], gpu=False, model_storage_directory=MODEL_DIR, verbose=False)
    logger.info("Модели загружены")


def recognize_easyocr(image_bytes: bytes) -> tuple[str | None, float, str]:
    results = reader.readtext(load_image(image_bytes), allowlist=ALLOWLIST, detail=1, paragraph=False)

    fragments = [(normalize(text), prob) for _, text, prob in results]
    fragments = [(text, prob) for text, prob in fragments if text]
    raw_text = " ".join(text for text, _ in fragments)

    # Сначала ищем номер в отдельных фрагментах, затем в склейке
    plate = None
    for text, _ in fragments:
        plate = find_plate(text)
        if plate:
            break
    if plate is None:
        plate = find_plate(raw_text.replace(" ", ""))

    confidence = round(sum(p for _, p in fragments) / len(fragments), 3) if fragments else 0.0
    return plate, confidence, raw_text


def recognize(image_bytes: bytes, task_name: str = "task") -> tuple[str | None, float, str]:
    if OCR_ENGINE == "easyocr":
        return recognize_easyocr(image_bytes)
    return recognize_tesseract(image_bytes, task_name)


# ============================================================
# Работа с очередями
# ============================================================

def send_result(channel, result: dict) -> None:
    channel.basic_publish(
        exchange="",
        routing_key=RESULT_QUEUE,
        body=json.dumps(result, ensure_ascii=False).encode("utf-8"),
        properties=pika.BasicProperties(
            content_type="application/json",
            delivery_mode=pika.DeliveryMode.Persistent,
        ),
    )


def handle(channel, method, properties, body: bytes) -> None:
    task_id = (properties.headers or {}).get("task_id")

    # Повторная доставка: на этом фото сервис уже аварийно завершался.
    # Не обрабатываем снова, иначе бесконечный цикл падений
    if method.redelivered:
        logger.warning("Задача %s пришла повторно после сбоя — отмечаем как ошибку", task_id)
        send_result(channel, {
            "task_id": task_id,
            "status": "failed",
            "error": "Сбой сервиса распознавания на этом фото",
        })
        channel.basic_ack(delivery_tag=method.delivery_tag)
        return

    logger.info("Задача %s: распознавание (%d КБ)", task_id, len(body) // 1024)
    started = time.monotonic()

    try:
        plate, confidence, raw_text = recognize(body, f"task{task_id}")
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

    send_result(channel, result)

    # Подтверждаем только после отправки результата:
    # если сервис упадёт раньше, фото вернётся в очередь (ЛР № 5)
    channel.basic_ack(delivery_tag=method.delivery_tag)

    logger.info(
        "Задача %s: %s, номер %s, %.1f сек",
        task_id, result["status"], result.get("plate"), time.monotonic() - started,
    )


def main() -> None:
    logger.info("Движок распознавания: %s", OCR_ENGINE)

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
