'use client';
import { useState, useRef } from 'react';

const API_URL = 'http://localhost:8000/api';

export default function OCRTestPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setPreview(URL.createObjectURL(file));
      setResult(null);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const response = await fetch(`${API_URL}/ocr/recognize`, {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      const data = await response.json();

      if (response.ok) {
        setResult(data);
      } else {
        setError(data.detail || 'Ошибка распознавания');
      }
    } catch (err) {
      setError('Ошибка подключения к серверу');
    } finally {
      setLoading(false);
    }
  };

  const clearForm = () => {
    setSelectedFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <h1 style={{ marginBottom: '20px' }}>🔍 Тест распознавания номеров (EasyOCR)</h1>

      <div style={{ marginBottom: '20px', padding: '16px', background: '#f5f5f5', borderRadius: '12px' }}>
        <p style={{ margin: '0 0 8px 0' }}><strong>📌 Как это работает:</strong></p>
        <ol style={{ margin: 0, paddingLeft: '20px' }}>
          <li>Выберите фото с номером автомобиля</li>
          <li>Нажмите "Распознать"</li>
          <li>EasyOCR определит текст и найдет номер</li>
        </ol>
      </div>

      <div style={{ marginBottom: '20px' }}>
        <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>
          📸 Выберите изображение:
        </label>
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          onChange={handleFileSelect}
          style={{ marginBottom: '10px' }}
        />

        {preview && (
          <div style={{ marginTop: '10px' }}>
            <img
              src={preview}
              alt="Preview"
              style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px', border: '1px solid #ddd' }}
            />
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <button
          onClick={handleUpload}
          disabled={!selectedFile || loading}
          style={{
            padding: '10px 24px',
            background: '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '8px',
            cursor: selectedFile && !loading ? 'pointer' : 'not-allowed',
            opacity: selectedFile && !loading ? 1 : 0.6
          }}
        >
          {loading ? '⏳ Распознавание...' : '🔍 Распознать'}
        </button>

        <button
          onClick={clearForm}
          style={{
            padding: '10px 24px',
            background: '#6c757d',
            color: 'white',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer'
          }}
        >
          🗑️ Очистить
        </button>
      </div>

      {error && (
        <div style={{ padding: '12px', background: '#f8d7da', borderRadius: '8px', color: '#721c24', marginBottom: '20px' }}>
          <strong>❌ Ошибка:</strong> {error}
        </div>
      )}

      {result && (
        <div style={{ background: '#e8f5e9', borderRadius: '12px', padding: '16px' }}>
          <h3 style={{ marginTop: 0, color: '#2e7d32' }}>✅ Результат распознавания</h3>

          <div style={{ marginBottom: '12px' }}>
            <strong>🚗 Распознанный номер:</strong>
            <div style={{ fontSize: '24px', fontFamily: 'monospace', marginTop: '5px' }}>
              {result.detected_plate || '❌ Не найден'}
            </div>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <strong>📝 Весь распознанный текст:</strong>
            <div style={{ background: 'white', padding: '8px', borderRadius: '8px', marginTop: '5px', fontFamily: 'monospace', fontSize: '12px', overflowX: 'auto' }}>
              {result.full_text || '—'}
            </div>
          </div>

          <details style={{ marginTop: '12px' }}>
            <summary style={{ cursor: 'pointer', color: '#666' }}>🔧 Подробности (технические)</summary>
            <div style={{ background: '#f5f5f5', padding: '12px', borderRadius: '8px', marginTop: '8px', fontSize: '12px', overflowX: 'auto' }}>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                {JSON.stringify(result.raw_results, null, 2)}
              </pre>
            </div>
          </details>
        </div>
      )}

      <div style={{ marginTop: '30px', padding: '16px', background: '#fff3cd', borderRadius: '12px', border: '1px solid #ffc107' }}>
        <h4 style={{ marginTop: 0 }}>💡 Совет для тестирования:</h4>
        <p style={{ marginBottom: 0 }}>Для лучшего распознавания выбирайте фото с чётким номером, хорошим освещением и контрастом.</p>
      </div>
    </div>
  );
}