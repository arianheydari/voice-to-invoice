"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";

interface RecorderProps {
  onAudio: (blob: Blob) => void;
  disabled?: boolean;
}

function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export default function Recorder({ onAudio, disabled }: RecorderProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopTimer();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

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
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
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
      setError(
        "Microphone access was blocked. Upload an audio file or type your invoice instead."
      );
    }
  }, [handleBlob]);

  const stop = useCallback(() => {
    recorderRef.current?.stop();
    setRecording(false);
    stopTimer();
  }, []);

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleBlob(file);
    e.target.value = "";
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <button
        type="button"
        onClick={recording ? stop : start}
        disabled={disabled}
        className={`relative flex h-24 w-24 items-center justify-center rounded-full text-white shadow-lg transition disabled:opacity-50 ${
          recording
            ? "bg-red-500 hover:bg-red-600"
            : "bg-indigo-600 hover:bg-indigo-700"
        }`}
        aria-label={recording ? "Stop recording" : "Start recording"}
      >
        {recording && (
          <span className="absolute inset-0 animate-ping rounded-full bg-red-500 opacity-40" />
        )}
        {recording ? (
          <span className="h-7 w-7 rounded-sm bg-white" />
        ) : (
          <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3Z" />
            <path d="M19 11a1 1 0 1 0-2 0 5 5 0 0 1-10 0 1 1 0 1 0-2 0 7 7 0 0 0 6 6.92V21a1 1 0 1 0 2 0v-3.08A7 7 0 0 0 19 11Z" />
          </svg>
        )}
      </button>

      <div className="h-5 text-sm font-medium tabular-nums text-slate-500">
        {recording ? (
          <span className="text-red-500">● Recording {formatTime(elapsed)}</span>
        ) : previewUrl ? (
          "Recorded — review below or re-record"
        ) : (
          "Tap to record your invoice"
        )}
      </div>

      {previewUrl && (
        <audio controls src={previewUrl} className="w-full max-w-sm" />
      )}

      <label className="cursor-pointer text-sm text-indigo-600 hover:underline">
        or upload an audio file
        <input
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={onFile}
          disabled={disabled}
        />
      </label>

      {error && <p className="text-center text-sm text-red-600">{error}</p>}
    </div>
  );
}
