FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

ENV DENTAL_DB=/data/production.sqlite
ENV DENTAL_DOCUMENT_ROOT=/data/documents

EXPOSE 8000

CMD ["sh", "-c", "python bootstrap.py; uvicorn app:app --host 0.0.0.0 --port 8000"]
