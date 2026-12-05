const express  = require('express');
const multer   = require('multer');
const FormData = require('form-data');
const axios    = require('axios');
const router   = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

router.post('/', upload.single('audio'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No audio received' });

  const key = process.env.GROQ_API_KEY;
  if (!key || key === 'your_groq_api_key_here') {
    return res.status(500).json({ error: 'GROQ_API_KEY not set in server/.env' });
  }

  try {
    const form = new FormData();
    form.append('file', req.file.buffer, {
      filename: 'audio.webm',
      contentType: req.file.mimetype || 'audio/webm',
    });
    form.append('model', 'whisper-large-v3-turbo');
    form.append('response_format', 'json');
    form.append('language', 'en');
    form.append('temperature', '0');

    const { data } = await axios.post(
      'https://api.groq.com/openai/v1/audio/transcriptions',
      form,
      {
        headers: { ...form.getHeaders(), Authorization: `Bearer ${key}` },
        timeout: 15000,
      }
    );

    console.log('Whisper heard:', data.text);
    res.json({ transcript: data.text || '' });
  } catch (err) {
    console.error('Transcribe error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Transcription failed' });
  }
});

module.exports = router;
