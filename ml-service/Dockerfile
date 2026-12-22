FROM python:3.11-slim

# Движок распознавания: tesseract (любой процессор) или easyocr (нужен AVX)
ARG OCR_ENGINE=tesseract

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV OCR_ENGINE=${OCR_ENGINE}

# Tesseract с готовой моделью русского языка
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       tesseract-ocr tesseract-ocr-rus tesseract-ocr-eng libglib2.0-0 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# EasyOCR и PyTorch ставятся только при OCR_ENGINE=easyocr
RUN if [ "$OCR_ENGINE" = "easyocr" ]; then \
      pip install --no-cache-dir torch==2.5.1 torchvision==0.20.1 \
        --index-url https://download.pytorch.org/whl/cpu \
      && pip install --no-cache-dir easyocr==1.7.2; \
    fi

COPY app ./app

CMD ["python", "-m", "app.worker"]
