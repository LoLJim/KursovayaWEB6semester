"""
Обмен сообщениями с ML-сервисом через RabbitMQ (ЛР № 5).

recognition.requested — фото для распознавания (backend -> ML)
recognition.completed — результат (ML -> backend)
"""

import json
import logging
import os
import threading
import time
from datetime import datetime, timezone

import pika

from app.database import SessionLocal
from app.models import RecognitionTask

logger = logging.getLogger("smart_parking.messaging")

RABBITMQ_URL = os.getenv("RABBITMQ_URL")
REQUEST_QUEUE = "recognition.requested"
RESULT_QUEUE = "recognition.completed"


def _params() -> pika.URLParameters:
    params = pika.URLParameters(RABBITMQ_URL)
    params.connection_attempts = 2
    params.retry_delay = 1
    return params


def publish_image(task_id: int, image: bytes) -> None:
    """Отправить фото в очередь. Ошибка — если RabbitMQ недоступен."""
    if not RABBITMQ_URL:
        raise RuntimeError("Не задана переменная RABBITMQ_URL")

    with pika.BlockingConnection(_params()) as connection:
        channel = connection.channel()
        channel.queue_declare(queue=REQUEST_QUEUE, durable=True)

        # Подтверждение от брокера, что сообщение сохранено
        channel.confirm_delivery()
        channel.basic_publish(
            exchange="",
            routing_key=REQUEST_QUEUE,
            body=image,
            properties=pika.BasicProperties(
                content_type="application/octet-stream",
                delivery_mode=pika.DeliveryMode.Persistent,
                headers={"task_id": task_id},
            ),
        )


def _handle_result(channel, method, properties, body: bytes) -> None:
    try:
        data = json.loads(body)

        with SessionLocal() as db:
            task = db.get(RecognitionTask, int(data["task_id"]))

            # Повторное сообщение (например, после переподключения) не меняет задачу
            if task is not None and task.status == "pending":
                task.status = data.get("status", "failed")
                task.plate = data.get("plate")
                task.confidence = data.get("confidence")
                task.raw_text = data.get("raw_text")
                task.error = data.get("error")
                task.completed_at = datetime.now(timezone.utc)
                db.commit()
    except Exception:
        logger.exception("Не удалось обработать результат распознавания")

    channel.basic_ack(delivery_tag=method.delivery_tag)


def _consume_forever() -> None:
    while True:
        try:
            connection = pika.BlockingConnection(_params())
            channel = connection.channel()
            channel.queue_declare(queue=RESULT_QUEUE, durable=True)
            channel.basic_qos(prefetch_count=10)
            channel.basic_consume(queue=RESULT_QUEUE, on_message_callback=_handle_result)

            logger.info("Приём результатов распознавания из очереди %s", RESULT_QUEUE)
            channel.start_consuming()
        except Exception:
            logger.warning("RabbitMQ недоступен, повтор через 5 секунд")
            time.sleep(5)


def start_result_consumer() -> None:
    """Приём результатов в отдельном потоке."""
    if not RABBITMQ_URL:
        logger.warning("RABBITMQ_URL не задан — распознавание номеров отключено")
        return

    threading.Thread(target=_consume_forever, name="recognition-results", daemon=True).start()
