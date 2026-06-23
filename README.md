# Video Classifier

Real-time video classification web app powered by **Teachable Machine**. Train a custom image model at [teachablemachine.withgoogle.com](https://teachablemachine.withgoogle.com/), paste your model link, and classify live webcam video or uploaded files.

## Quick Start

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Open [http://localhost:8000](http://localhost:8000).

### Optional: pre-configure your model URL

```bash
export TM_MODEL_URL="https://teachablemachine.withgoogle.com/models/your-model-id/"
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## How to get your Teachable Machine model link

1. Go to [Teachable Machine](https://teachablemachine.withgoogle.com/) → **Image Project**
2. Add classes and train with webcam snapshots or image files
3. Click **Export Model** → **Tensorflow.js** → **Upload** (shareable link)
4. Copy the link (e.g. `https://teachablemachine.withgoogle.com/models/abc123/`)
5. Paste it into the app and click **Load Model**

## Features

- **Teachable Machine API** — uses the official `@teachablemachine/image` library (TensorFlow.js)
- **Live Camera** — runs inference in the browser (~3 fps) with label overlay
- **Upload Video** — samples frames and aggregates top class scores
- **URL persistence** — your model link is saved in browser localStorage

## Architecture

```
Browser
  ├── @teachablemachine/image  → loads model.json + metadata.json from Google CDN
  ├── Webcam / video element   → model.predict()
  └── Labels displayed in UI

FastAPI (Python)
  └── Serves static UI + optional TM_MODEL_URL default
```

Teachable Machine does not provide a hosted REST API. Inference runs in the browser via TensorFlow.js, which is the official integration path.

## API

| Endpoint | Method | Description |
|---|---|---|
| `/` | GET | Web UI |
| `/health` | GET | Health check |
| `/api/config` | GET | Server default model URL (`TM_MODEL_URL` env var) |

## Project Structure

```
video-classifier/
├── backend/
│   ├── main.py          # FastAPI static server
│   ├── requirements.txt
│   └── static/          # Frontend (HTML/CSS/JS + TM library)
└── README.md
```
