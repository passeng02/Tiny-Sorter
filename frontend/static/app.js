const PREDICT_INTERVAL_MS = 300;
const STORAGE_KEY = "tm_model_url";

let model = null;
let stream = null;
let predictTimer = null;
let isRunning = false;
let port;
let writer;
let isConnected = false;

const modelUrlInput = document.getElementById("model-url");
const loadModelBtn = document.getElementById("load-model-btn");
const modelStatus = document.getElementById("model-status");
const webcam = document.getElementById("webcam");
const placeholder = document.getElementById("camera-placeholder");
const overlay = document.getElementById("live-overlay");
const liveLabel = document.getElementById("live-label");
const liveConfidence = document.getElementById("live-confidence");
const startBtn = document.getElementById("start-btn");
const stopBtn = document.getElementById("stop-btn");
const statusBadge = document.getElementById("status-badge");
const connectBtn = document.getElementById("connectBtn");

connectBtn.addEventListener("click", async () => {

  try {

      port = await navigator.serial.requestPort();

      await port.open({
          baudRate: 9600
      });

      const encoder = new TextEncoderStream();
      encoder.readable.pipeTo(port.writable);

      writer = encoder.writable.getWriter();

      connectBtn.textContent = "Connected";

      isConnected = true;
  } catch(err) {
      console.error(err);
  }
});

function normalizeModelUrl(url) {
  const trimmed = url.trim();
  if (!trimmed) return "";
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
}

function tmPredictionsToResults(predictions) {
  return predictions
    .map((p) => ({
      label: p.className,
      confidence: Math.round(p.probability * 10000) / 100,
    }))
    .sort((a, b) => b.confidence - a.confidence);
}

function setModelStatus(text, type = "idle") {
  modelStatus.textContent = text;
  modelStatus.className = `model-status status-${type}`;
}

function setStatus(text, type = "idle") {
  statusBadge.textContent = text;
  statusBadge.className = `badge badge-${type}`;
}

function renderPredictions(listEl, predictions) {
  if (!predictions.length) {
    listEl.innerHTML = '<li class="prediction-empty">No predictions</li>';
    return;
  }

  listEl.innerHTML = predictions
    .map((p, i) => `
      <li class="prediction-item">
        <span class="prediction-rank">${i + 1}</span>
        <span class="prediction-label">${p.label}</span>
        <div class="prediction-bar-wrap">
          <div class="prediction-bar" style="width: ${p.confidence}%"></div>
        </div>
        <span class="prediction-confidence">${p.confidence}%</span>
      </li>
    `)
    .join("");
}

function moveServo(label) {
  labels = model.getClassLabels()
  switch (label) {
    case labels[0]:
      writer.write("160\n");
      console.log("Moving servo to 160 degrees");
      break;
    case labels[1]:
      writer.write("30\n");
      console.log("Moving servo to 30 degrees");
      break;
    case labels[2]:
      writer.write("90\n");
      console.log("Moving servo to 90 degrees");
      break;
  }
}
function showLivePrediction(predictions) {
  const top = predictions[0];
  liveLabel.textContent = top.label;
  liveConfidence.textContent = `${top.confidence}%`;
  overlay.classList.remove("hidden");
  if (isConnected) {
    moveServo(top.label);
  }
}

async function loadTeachableMachineModel(url) {
  const baseUrl = normalizeModelUrl(url);
  if (!baseUrl.includes("teachablemachine.withgoogle.com/models/")) {
    throw new Error("URL must be a Teachable Machine model link");
  }

  loadModelBtn.disabled = true;
  setModelStatus("Loading model…", "loading");

  try {
    const modelURL = `${baseUrl}model.json`;
    const metadataURL = `${baseUrl}metadata.json`;
    model = await tmImage.load(modelURL, metadataURL);

    localStorage.setItem(STORAGE_KEY, baseUrl);
    const labels = model.getClassLabels().join(", ");
    setModelStatus(`Loaded — classes: ${labels}`, "ready");
    startBtn.disabled = false;
    return model;
  } catch (err) {
    model = null;
    startBtn.disabled = true;
    setModelStatus(`Failed to load model: ${err.message}`, "error");
    throw err;
  } finally {
    loadModelBtn.disabled = false;
  }
}

async function predictFrame() {
  if (!model || !isRunning) return;

  try {
    const raw = await model.predict(webcam, false);
    showLivePrediction(tmPredictionsToResults(raw));
  } catch (err) {
    console.error("Prediction error:", err);
  }
}

async function startCamera() {
  if (!model) {
    setModelStatus("Load a model first", "error");
    return;
  }

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 300 }, height: { ideal: 480 } },
      audio: false,
    });

    webcam.srcObject = stream;
    placeholder.classList.add("hidden");

    isRunning = true;
    predictTimer = setInterval(predictFrame, PREDICT_INTERVAL_MS);
    startBtn.disabled = true;
    stopBtn.disabled = false;
    setStatus("Live", "live");
  } catch (err) {
    setStatus("Camera error", "error");
    console.error(err);
  }
}

function stopCamera() {
  isRunning = false;
  clearInterval(predictTimer);

  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }

  webcam.srcObject = null;
  placeholder.classList.remove("hidden");
  overlay.classList.add("hidden");
  startBtn.disabled = !model;
  stopBtn.disabled = true;
  setStatus("Idle", "idle");
  }

async function analyzeVideo(file) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.src = URL.createObjectURL(file);

  await new Promise((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("Could not read video file"));
  });

  const duration = video.duration;
  if (!duration || !Number.isFinite(duration)) {
    URL.revokeObjectURL(video.src);
    throw new Error("Video has no readable duration");
  }

  const sampleInterval = 0.2;
  const labelScores = {};
  let framesProcessed = 0;

  for (let t = 0; t < duration; t += sampleInterval) {
    video.currentTime = t;
    await new Promise((resolve) => {
      video.onseeked = () => resolve();
    });

    const raw = await model.predict(video, false);
    for (const p of raw) {
      const conf = p.probability * 100;
      labelScores[p.className] = Math.max(labelScores[p.className] || 0, conf);
    }
    framesProcessed += 1;
  }

  URL.revokeObjectURL(video.src);

  const predictions = Object.entries(labelScores)
    .map(([label, confidence]) => ({
      label,
      confidence: Math.round(confidence * 100) / 100,
    }))
    .sort((a, b) => b.confidence - a.confidence);

  return { frames_analyzed: framesProcessed, predictions };
}

// Tab switching
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
  });
});

loadModelBtn.addEventListener("click", () => {
  loadTeachableMachineModel(modelUrlInput.value);
});

startBtn.addEventListener("click", startCamera);
stopBtn.addEventListener("click", stopCamera);

// Upload handling
const dropZone = document.getElementById("drop-zone");
const fileInput = document.getElementById("file-input");
const uploadProgress = document.getElementById("upload-progress");
const uploadResults = document.getElementById("upload-results");
const uploadPredictions = document.getElementById("upload-predictions");
const framesInfo = document.getElementById("frames-info");

dropZone.addEventListener("click", () => fileInput.click());

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("drag-over");
});

dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  const file = e.dataTransfer.files[0];
  if (file) uploadVideo(file);
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (file) uploadVideo(file);
});

async function uploadVideo(file) {
  if (!model) {
    framesInfo.textContent = "Load a Teachable Machine model first";
    uploadResults.classList.remove("hidden");
    uploadPredictions.innerHTML = "";
    return;
  }

  uploadResults.classList.add("hidden");
  uploadProgress.classList.remove("hidden");

  try {
    const data = await analyzeVideo(file);
    framesInfo.textContent = `Analyzed ${data.frames_analyzed} frames`;
    renderPredictions(uploadPredictions, data.predictions);
    uploadResults.classList.remove("hidden");
  } catch (err) {
    framesInfo.textContent = `Error: ${err.message}`;
    uploadResults.classList.remove("hidden");
    uploadPredictions.innerHTML = "";
  } finally {
    uploadProgress.classList.add("hidden");
    fileInput.value = "";
  }
}

// Bootstrap: restore saved URL or server default
(async function init() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    modelUrlInput.value = saved;
    try {
      await loadTeachableMachineModel(saved);
      return;
    } catch {
      // fall through to server default
    }
  }

  try {
    const res = await fetch("/api/config");
    const cfg = await res.json();
    if (cfg.default_model_url) {
      modelUrlInput.value = cfg.default_model_url;
      await loadTeachableMachineModel(cfg.default_model_url);
    }
  } catch (err) {
    console.warn("Could not load server config:", err);
  }
})();
