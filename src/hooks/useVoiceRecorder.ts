import { useCallback, useEffect, useRef, useState } from "react";
import { LanguageCode } from "../types/farm";

interface RecordedAudio {
  base64: string;
  mimeType: string;
}

interface UseVoiceRecorderOptions {
  language: LanguageCode;
  maxDurationSeconds?: number;
  onRecordingComplete: (audio: RecordedAudio) => void;
}

export function useVoiceRecorder({
  language,
  maxDurationSeconds = 45,
  onRecordingComplete,
}: UseVoiceRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>([0.18, 0.24, 0.3, 0.22, 0.16]);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const onCompleteRef = useRef(onRecordingComplete);
  onCompleteRef.current = onRecordingComplete;

  const cleanupResources = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setElapsedSeconds(0);
    setAudioLevels([0.18, 0.24, 0.3, 0.22, 0.16]);
  }, []);

  useEffect(() => {
    return () => {
      cleanupResources();
    };
  }, [cleanupResources]);

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        const commaIndex = result.indexOf(",");
        resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
      };
      reader.onerror = () => reject(new Error("Failed to read recorded audio."));
      reader.readAsDataURL(blob);
    });

  const stopRecording = useCallback(() => {
    cancelledRef.current = false;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      cleanupResources();
    }
  }, [cleanupResources]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      cleanupResources();
    }
  }, [cleanupResources]);

  const startRecording = useCallback(async () => {
    setError(null);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError(
        language === "te"
          ? "ఈ బ్రౌజర్‌లో మైక్రోఫోన్ సపోర్ట్ లేదు. దయచేసి కింద టైప్ చేసి అడగండి."
          : "Microphone access is not supported in this browser. Please type your question below.",
      );
      return;
    }

    if (typeof MediaRecorder === "undefined") {
      setError(
        language === "te"
          ? "వాయిస్ రికార్డింగ్ ఈ పరికరంలో అందుబాటులో లేదు. దయచేసి టైప్ చేసి అడగండి."
          : "Voice recording is unavailable on this browser. Please type your question below.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;

      const candidateTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const chosenMimeType = candidateTypes.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";

      const recorder = chosenMimeType
        ? new MediaRecorder(stream, { mimeType: chosenMimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelledRef.current;
        const mimeType = recorder.mimeType || chosenMimeType || "audio/webm";
        const recordedBlob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        cleanupResources();

        if (wasCancelled) {
          return;
        }

        if (recordedBlob.size < 400) {
          setError(
            language === "te"
              ? "రికార్డింగ్ చాలా తక్కువ సమయం జరిగింది. దయచేసి మైక్రోఫోన్ నొక్కి స్పష్టంగా మాట్లాడండి."
              : "Recording was too short. Tap the microphone and speak your question clearly.",
          );
          return;
        }

        try {
          const base64 = await blobToBase64(recordedBlob);
          onCompleteRef.current({
            base64,
            mimeType: mimeType.split(";")[0] || "audio/webm",
          });
        } catch {
          setError(
            language === "te"
              ? "వాయిస్ ఫైల్‌ను ప్రాసెస్ చేయలేకపోయాము. దయచేసి మళ్ళీ ప్రయత్నించండి."
              : "Could not process the recorded audio. Please try again.",
          );
        }
      };

      // Live audio amplitude meter using Web Audio API
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const freqData = new Uint8Array(analyser.frequencyBinCount);

          const updateLevels = () => {
            analyser.getByteFrequencyData(freqData);
            const buckets = [2, 5, 9, 13, 18].map((idx) => {
              const val = freqData[idx] ?? 0;
              return Math.max(0.18, Math.min(1, val / 160));
            });
            setAudioLevels(buckets);
            rafRef.current = window.requestAnimationFrame(updateLevels);
          };
          rafRef.current = window.requestAnimationFrame(updateLevels);
        }
      } catch {
        // Ignore visualizer failure; recording still works normally.
      }

      recorder.start(250);
      setIsRecording(true);
      setElapsedSeconds(0);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSeconds(secs);
        if (secs >= maxDurationSeconds) {
          stopRecording();
        }
      }, 250);
    } catch (err: unknown) {
      cleanupResources();
      const errName = err instanceof DOMException ? err.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setError(
          language === "te"
            ? "మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. బ్రౌజర్ అడ్రస్ బార్‌లో మైక్రోఫోన్ అనుమతించి మళ్ళీ ప్రయత్నించండి, లేదా కింద టైప్ చేయండి."
            : "Microphone permission was blocked. Please allow microphone access in your browser address bar, or type your question below.",
        );
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setError(
          language === "te"
            ? "మైక్రోఫోన్ కనుగొనబడలేదు. దయచేసి మీ మైక్రోఫోన్ కనెక్ట్ చేయండి లేదా కింద టైప్ చేయండి."
            : "No microphone was found on this device. Connect a microphone or type your question below.",
        );
      } else {
        setError(
          language === "te"
            ? "మైక్రోఫోన్ ప్రారంభించడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ ప్రయత్నించండి లేదా టైప్ చేయండి."
            : "Could not start the microphone. Please try again or type your question below.",
        );
      }
    }
  }, [cleanupResources, language, maxDurationSeconds, stopRecording]);

  const clearError = useCallback(() => setError(null), []);

  return {
    isRecording,
    elapsedSeconds,
    audioLevels,
    error,
    clearError,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
