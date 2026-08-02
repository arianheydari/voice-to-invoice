"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";

interface RecorderProps {
  onAudio: (blob: Blob) => void;
  disabled?: boolean;
}

function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

// A fixed, organic-looking silhouette for the idle (silent) state.
const IDLE = Array.from({ length: 56 }, (_, i) =>
  Math.round(6 + 22 * Math.abs(Math.sin(i * 0.5) * Math.cos(i * 0.17)))
);

export default function Recorder({ onAudio, disabled }: RecorderProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const colorsRef = useRef({ accent: "#0c5c4c", faint: "#dad7cc" });

  const paint = useCallback((heights: number[], live: boolean) => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = c.getBoundingClientRect();
    if (c.width !== Math.floor(rect.width * dpr)) {
      c.width = Math.floor(rect.width * dpr);
      c.height = Math.floor(rect.height * dpr);
    }
    const W = rect.width;
    const H = rect.height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const n = heights.length;
    const gap = 3;
    const barW = Math.max(2, (W - gap * (n - 1)) / n);
    const mid = H / 2;
    ctx.fillStyle = live ? colorsRef.current.accent : colorsRef.current.faint;

    for (let i = 0; i < n; i++) {
      const h = Math.max(2, Math.min(H, heights[i]));
      const x = i * (barW + gap);
      const y = mid - h / 2;
      const r = barW / 2;
      // rounded bar
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + barW, y, x + barW, y + h, r);
      ctx.arcTo(x + barW, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + barW, y, r);
      ctx.closePath();
      ctx.fill();
    }
  }, []);

  const drawIdle = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const H = c.getBoundingClientRect().height || 72;
    paint(
      IDLE.map((v) => (v / 28) * (H * 0.55)),
      false
    );
  }, [paint]);

  // Read theme colors + draw the resting state once mounted.
  useEffect(() => {
    const cs = getComputedStyle(document.documentElement);
    colorsRef.current = {
      accent: cs.getPropertyValue("--accent").trim() || "#0c5c4c",
      faint: cs.getPropertyValue("--line-strong").trim() || "#dad7cc",
    };
    drawIdle();
    const ro = new ResizeObserver(() => drawIdle());
    if (canvasRef.current) ro.observe(canvasRef.current);
    return () => ro.disconnect();
  }, [drawIdle]);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const teardownAudio = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    analyserRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
      teardownAudio();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl, teardownAudio]);

  const handleBlob = useCallback(
    (blob: Blob) => {
      setPreviewUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
      onAudio(blob);
    },
    [onAudio]
  );

  const start = useCallback(async () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      setError("Recording isn't supported here — upload a file or type instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Live signal visualisation.
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser); // not to destination — no playback
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;

      const bins = analyser.frequencyBinCount;
      const data = new Uint8Array(bins);
      const bars = 56;
      const H = () => canvasRef.current?.getBoundingClientRect().height || 72;
      const loop = () => {
        const a = analyserRef.current;
        if (!a) return;
        a.getByteFrequencyData(data);
        const h = H();
        const heights = Array.from({ length: bars }, (_, i) => {
          const idx = Math.floor((i / bars) * bins * 0.7);
          return Math.max(2, (data[idx] / 255) * h * 0.92);
        });
        paint(heights, true);
        rafRef.current = requestAnimationFrame(loop);
      };
      loop();

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        handleBlob(blob);
      };
      recorderRef.current = recorder;
      recorder.start();

      setRecording(true);
      setElapsed(0);
      timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    } catch {
      teardownAudio();
      setError(
        "Microphone access was blocked. Upload an audio file or type your invoice instead."
      );
    }
  }, [handleBlob, paint, teardownAudio]);

  const stop = useCallback(() => {
    recorderRef.current?.stop();
    setRecording(false);
    stopTimer();
    teardownAudio();
    drawIdle();
  }, [teardownAudio, drawIdle]);

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleBlob(file);
    e.target.value = "";
  };

  return (
    <div className="flex flex-col items-center gap-6">
      <button
        type="button"
        onClick={recording ? stop : start}
        disabled={disabled}
        className={`relative flex h-24 w-24 items-center justify-center rounded-full text-white shadow-lg transition disabled:opacity-50 ${
          recording ? "bg-danger" : "bg-accent hover:bg-accent-deep"
        }`}
        aria-label={recording ? "Stop recording" : "Start recording"}
      >
        {recording && (
          <span className="absolute inset-0 animate-ping rounded-full bg-danger opacity-30" />
        )}
        {recording ? (
          <span className="h-7 w-7 rounded-[5px] bg-white" />
        ) : (
          <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3Z" />
            <path d="M19 11a1 1 0 1 0-2 0 5 5 0 0 1-10 0 1 1 0 1 0-2 0 7 7 0 0 0 6 6.92V21a1 1 0 1 0 2 0v-3.08A7 7 0 0 0 19 11Z" />
          </svg>
        )}
      </button>

      <div className="flex items-center gap-2 font-mono text-[13px] tabular-nums">
        {recording ? (
          <span className="flex items-center gap-2 text-danger">
            <span className="h-2 w-2 rounded-full bg-danger" />
            REC {formatTime(elapsed)}
          </span>
        ) : previewUrl ? (
          <span className="text-ink-soft">Recorded — review below or re-record</span>
        ) : (
          <span className="text-ink-faint">Tap to record your invoice</span>
        )}
      </div>

      {/* The signal — signature element */}
      <canvas
        ref={canvasRef}
        className="h-[72px] w-full rounded-lg"
        aria-hidden
      />

      {previewUrl && (
        <audio controls src={previewUrl} className="w-full max-w-sm" />
      )}

      <label className="cursor-pointer font-mono text-[12px] uppercase tracking-[0.14em] text-accent hover:underline">
        or upload a file
        <input
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={onFile}
          disabled={disabled}
        />
      </label>

      {error && <p className="text-center text-sm text-danger">{error}</p>}
    </div>
  );
}
