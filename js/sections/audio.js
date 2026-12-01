import { registerSection } from "../core/registry.js";
import {
  controlRange,
  downloadBlob,
  el,
  formatBytes,
  setupDropzone,
} from "../core/ui.js";
import { degradeAudio, drawWaveform } from "../effects/audio/degrade.js";
import { mountTextToSpeech } from "./audio-tts.js";

const DEMO_SRC = "assets/demo-call.wav";
const DEMO_NAME = "demo-call.wav";

function mountAudioDegrade(root) {
  const state = {
    file: null,
    buffer: null,
    resultUrl: null,
    options: {
      targetRate: 11025,
      bitDepth: 8,
      lowpass: 3400,
      noise: 0.025,
      drive: 1.7,
    },
  };

  const status = el("div", { className: "status" });
  const wave = el("canvas", { className: "wave", width: 900, height: 88 });
  const audio = el("audio", { controls: true });
  const applyBtn = el("button", { className: "btn", type: "button", text: "Испортить звук", disabled: true });
  const downloadBtn = el("button", {
    className: "btn btn-ghost",
    type: "button",
    text: "Скачать WAV",
    disabled: true,
  });

  const drop = el("div", { className: "dropzone" }, [
    el("strong", { text: "Перетащите аудио сюда" }),
    el("span", { text: "Или оставьте демо-звонок. Подойдут MP3, WAV, OGG, M4A" }),
  ]);

  function isAudioFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith("audio/")) return true;
    return /\.(mp3|wav|ogg|m4a|aac|flac|webm|opus)$/i.test(file.name || "");
  }

  function clearResult() {
    downloadBtn.disabled = true;
    if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    state.resultUrl = null;
  }

  async function setSourceBuffer(buffer, fileName, bytes, previewUrl) {
    state.buffer = buffer;
    state.file = { name: fileName, size: bytes };
    applyBtn.disabled = false;
    clearResult();
    if (previewUrl) {
      audio.src = previewUrl;
    } else {
      audio.removeAttribute("src");
    }
    status.textContent = `${fileName} · ${formatBytes(bytes)}`;
  }

  setupDropzone(drop, {
    accept: "audio/*,audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a,.aac,.flac",
    onFile: async (file) => {
      try {
        if (!isAudioFile(file)) {
          status.textContent = "Нужен аудиофайл: MP3, WAV, OGG или M4A";
          return;
        }
        status.textContent = "Читаю файл...";
        const buffer = await file.arrayBuffer();
        const url = URL.createObjectURL(file);
        await setSourceBuffer(buffer, file.name, file.size, url);
      } catch (err) {
        console.error(err);
        status.textContent = "Не удалось открыть этот файл";
      }
    },
  });

  async function loadDemo() {
    try {
      status.textContent = "Загружаю демо...";
      const res = await fetch(DEMO_SRC);
      if (!res.ok) throw new Error(`demo HTTP ${res.status}`);
      const buffer = await res.arrayBuffer();
      await setSourceBuffer(buffer, DEMO_NAME, buffer.byteLength, DEMO_SRC);
    } catch (err) {
      console.error(err);
      status.textContent = "Демо не загрузилось - выберите файл сами";
    }
  }

  const controls = el("div", { className: "controls" }, [
    controlRange({
      id: "au-rate",
      label: "Частота дискретизации",
      min: 4000,
      max: 22050,
      step: 25,
      value: state.options.targetRate,
      onInput: (v) => {
        state.options.targetRate = v;
      },
    }),
    controlRange({
      id: "au-bits",
      label: "Битность",
      min: 4,
      max: 12,
      step: 1,
      value: state.options.bitDepth,
      onInput: (v) => {
        state.options.bitDepth = v;
      },
    }),
    controlRange({
      id: "au-lp",
      label: "Верхняя частота",
      min: 1000,
      max: 8000,
      step: 50,
      value: state.options.lowpass,
      onInput: (v) => {
        state.options.lowpass = v;
      },
    }),
    controlRange({
      id: "au-noise",
      label: "Шум",
      min: 0,
      max: 0.1,
      step: 0.005,
      value: state.options.noise,
      onInput: (v) => {
        state.options.noise = v;
      },
    }),
    controlRange({
      id: "au-drive",
      label: "Перегруз",
      min: 0.8,
      max: 3,
      step: 0.1,
      value: state.options.drive,
      onInput: (v) => {
        state.options.drive = v;
      },
    }),
  ]);

  applyBtn.addEventListener("click", async () => {
    if (!state.buffer) return;
    applyBtn.disabled = true;
    status.textContent = "Обрабатываю...";
    try {
      const result = await degradeAudio(state.buffer.slice(0), state.options);
      drawWaveform(wave, result.samples);
      if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
      state.resultUrl = URL.createObjectURL(result.blob);
      audio.src = state.resultUrl;
      downloadBtn.disabled = false;
      status.textContent = `Готово · ${result.sampleRate} Hz · ${result.duration.toFixed(2)} с · ${formatBytes(result.blob.size)}`;
    } catch (err) {
      console.error(err);
      status.textContent = err?.message
        ? `Не получилось обработать: ${err.message}`
        : "Не получилось обработать звук";
    } finally {
      applyBtn.disabled = !state.buffer;
    }
  });

  downloadBtn.addEventListener("click", () => {
    if (!state.resultUrl) return;
    const base = (state.file?.name || "audio").replace(/\.[^.]+$/, "");
    fetch(state.resultUrl)
      .then((r) => r.blob())
      .then((blob) => downloadBlob(blob, `${base}-degraded.wav`));
  });

  root.append(
    el("div", { className: "panel" }, [drop, status]),
    el("div", { className: "workspace" }, [
      el("div", { className: "panel" }, [
        el("div", { className: "preview-box" }, [wave, audio]),
      ]),
      el("div", { className: "panel" }, [
        controls,
        el("div", { className: "toolbar" }, [downloadBtn, applyBtn]),
        el("p", {
          className: "hint",
          text: "Демо уже загружено. Чем ниже частота и битность, тем больше похоже на старый телефон или кассету.",
        }),
      ]),
    ])
  );

  loadDemo();

  return {
    dispose() {
      if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
      state.buffer = null;
    },
  };
}

registerSection({
  id: "audio",
  order: 20,
  title: "Звук",
  navLabel: "Звук",
  description: "Испортить аудио до «телефонного» качества или озвучить текст голосом устройства.",
  tools: [
    {
      id: "degrade",
      order: 10,
      title: "Ухудшить качество",
      description: "Сжимает звук: меньше частоты, грубее битность, шум и лёгкий перегруз. На выходе WAV.",
      mount: mountAudioDegrade,
    },
    {
      id: "tts",
      order: 20,
      title: "Озвучка текста",
      description: "Вставьте текст и послушайте его. Голоса берутся из вашей системы.",
      mount: mountTextToSpeech,
    },
  ],
});
