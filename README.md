# FarmVoice AI

FarmVoice AI is a bilingual agricultural voice and chat assistant designed for farmers in **English** and **Telugu (తెలుగు)**. Farmers can ask questions using their microphone or keyboard and receive clear, practical advice on crop selection, soil preparation, irrigation, fertilizers, pest management, and general farming—delivered in both readable text and natural spoken audio.

## Key Features

- **Voice Input via Microphone**: Record spoken questions in English or Telugu with real-time audio level feedback and Gemini speech transcription (`gemini-3.5-transcribe`).
- **Text Input Alternative**: Type questions or tap curated farming starters anytime.
- **Bilingual Support (English & Telugu)**: Switch seamlessly between English and Telugu for the entire interface, AI responses, and voice playback.
- **Natural Text-to-Speech**: Listen to answers aloud using Gemini TTS (`gemini-3.8-flash-lite-tts`) with automatic browser speech synthesis fallback.
- **Responsible Agricultural Guidance**: Uses simple, farmer-friendly language, avoids guaranteed claims on uncertain outcomes, and reminds farmers to verify chemical dosages and local conditions with agricultural officers.
- **Mobile-Friendly & Daylight-Legible**: Large touch targets (`>= 44px`), high-contrast surfaces, and responsive desktop/mobile layout.

## Setup Instructions

### 1. Prerequisites

- Node.js 20 or higher
- A Google Gemini API key

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and set your Gemini API key:

```env
GEMINI_API_KEY="your_gemini_api_key_here"
```

### 4. Start the Application

For local development (runs the Express API server + Vite frontend on port 3000):

```bash
npm run dev
```

For production build and serve:

```bash
npm run build
NODE_ENV=production npm start
```

Open `http://localhost:3000` in your browser and allow microphone access when prompted to use voice input.

## API Routes

- `POST /api/ask` — Sends farming questions and recent chat history to Gemini (`gemini-4-hydrogen`) and returns structured guidance, a spoken summary, topic category, caution note, and follow-up prompts.
- `POST /api/transcribe` — Transcribes recorded microphone audio (`gemini-3.5-transcribe`) in English or Telugu.
- `POST /api/tts` — Generates spoken WAV audio (`gemini-3.8-flash-lite-tts`) in English or Telugu.
- `GET /api/health` — Server health check.

## Agricultural Advisory Notice

FarmVoice AI provides general educational and practical farming guidance. Crop yields, weather, soil conditions, and pest pressure vary by region. Always verify chemical labels and exact dosages with your local agricultural extension officer, Krishi Vigyan Kendra (KVK), or Rythu Bharosa Kendra (RBK).
