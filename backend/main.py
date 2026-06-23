import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

STATIC_DIR = Path(__file__).parent.parent / "frontend" / "static"

# Optional: set your Teachable Machine model URL before starting the server
# export TM_MODEL_URL="https://teachablemachine.withgoogle.com/models/your-model-id/"
DEFAULT_TM_MODEL_URL = os.environ.get("TM_MODEL_URL", "").strip()

app = FastAPI(title="Video Classifier")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/config")
def config():
    return {
        "default_model_url": DEFAULT_TM_MODEL_URL,
        "provider": "teachable-machine",
    }
