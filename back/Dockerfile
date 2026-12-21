FROM python:3.11-slim

WORKDIR /app

# Не создавать .pyc и сразу выводить логи
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# --reload задаётся только в docker-compose для разработки
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
