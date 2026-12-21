from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
import easyocr
import numpy as np
from PIL import Image
import io
import re
import os

router = APIRouter(prefix="/ocr", tags=["ocr"])

# Загружаем модель один раз при старте (глобально)
# Поддерживает русский и английский языки
try:
    reader = easyocr.Reader(['ru', 'en'], gpu=False, verbose=False)
    print("✅ EasyOCR загружен успешно")
except Exception as e:
    print(f"❌ Ошибка загрузки EasyOCR: {e}")
    reader = None


def extract_plate_number(text: str) -> str:
    """
    Извлекает номер автомобиля из распознанного текста
    Форматы: A123BC77, А123ВС77, A123BC 77, А123ВС 77
    """
    # Паттерн для российских номеров
    patterns = [
        r'[АВЕКМНОРСТУХA-Z]\d{3}[АВЕКМНОРСТУХA-Z]{2}\d{2,3}',  # A123BC77
        r'[АВЕКМНОРСТУХA-Z]\d{3}[АВЕКМНОРСТУХA-Z]{2}\s\d{2,3}',  # A123BC 77
        r'\d{3}[АВЕКМНОРСТУХA-Z]{2}\d{2,3}',  # 123BC77 (без буквы в начале)
    ]

    text_upper = text.upper()
    for pattern in patterns:
        match = re.search(pattern, text_upper)
        if match:
            # Убираем пробелы
            plate = match.group(0).replace(' ', '')
            # Проверяем длину (должна быть 8-9 символов)
            if len(plate) >= 7 and len(plate) <= 9:
                return plate
    return None


def extract_all_text(text: str) -> str:
    """Очищает текст от мусора"""
    # Убираем лишние пробелы и спецсимволы
    cleaned = re.sub(r'[^\w\sА-Яа-яA-Za-z0-9]', ' ', text)
    cleaned = re.sub(r'\s+', ' ', cleaned)
    return cleaned.strip()


@router.post("/recognize")
async def recognize_text(file: UploadFile = File(...)):
    """
    Распознаёт текст на загруженном изображении
    """
    if not reader:
        raise HTTPException(status_code=503, detail="OCR сервис не загружен")

    # Проверяем тип файла
    if not file.content_type.startswith('image/'):
        raise HTTPException(status_code=400, detail="Файл должен быть изображением")

    try:
        # Читаем файл
        contents = await file.read()

        # Конвертируем в PIL Image
        image = Image.open(io.BytesIO(contents))

        # Конвертируем в RGB (если нужно)
        if image.mode != 'RGB':
            image = image.convert('RGB')

        # Конвертируем в numpy array для EasyOCR
        image_np = np.array(image)

        # Распознаём текст
        results = reader.readtext(image_np, detail=0, paragraph=False)

        # Объединяем все распознанные тексты
        all_text = ' '.join(results)
        cleaned_text = extract_all_text(all_text)

        # Пробуем найти номер автомобиля
        plate_number = extract_plate_number(all_text)

        return JSONResponse(content={
            "success": True,
            "full_text": cleaned_text,
            "detected_plate": plate_number,
            "raw_results": results[:10]  # первые 10 результатов для отладки
        })

    except Exception as e:
        print(f"Ошибка распознавания: {e}")
        raise HTTPException(status_code=500, detail=f"Ошибка распознавания: {str(e)}")


@router.get("/health")
async def health_check():
    """Проверка статуса OCR сервиса"""
    return {
        "status": "ok" if reader else "error",
        "model_loaded": reader is not None
    }