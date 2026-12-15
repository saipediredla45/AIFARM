import { useCallback, useEffect, useRef, useState } from "react";
import { LanguageCode } from "../types/farm";

function splitIntoSpeechChunks(text: string, firstChunkMax = 140, nextChunkMax = 240): string[] {
  const cleaned = text.replace(/[*#_`]/g, "").replace(/\s+/g, " ").trim().slice(0, 750);
  if (!cleaned) return [];

  // Split cleanly on sentence endings (English + Telugu danda / newline boundaries)
  const rawSentences = cleaned
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawSentences.length === 0) return [cleaned.slice(0, firstChunkMax)];

  const chunks: string[] = [];
  let current = "";

  for (const sentence of rawSentences) {
    const limit = chunks.length === 0 ? firstChunkMax : nextChunkMax;
    if (!current) {
      if (sentence.length <= limit) {
        current = sentence;
      } else {
        // Break overly long first sentence at a natural comma/space boundary for instant start
        const slice = sentence.slice(0, limit);
        const breakAt = Math.max(slice.lastIndexOf(", "), slice.lastIndexOf(" "));
        const head = breakAt > 40 ? sentence.slice(0, breakAt).trim() : slice.trim();
        const tail = sentence.slice(head.length).trim();
        chunks.push(head);
        current = tail;
      }
    } else if (current.length + 1 + sentence.length <= limit) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks.slice(0, 4);
}

function selectBestLocalVoice(
  voices: SpeechSynthesisVoice[],
  language: LanguageCode,
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  if (language === "te") {
    const teluguVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("te"));
    if (teluguVoices.length === 0) return null;
    return (
      teluguVoices.find((v) => /google|natural|neural/i.test(v.name)) ||
      teluguVoices[0]
    );
  }

  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  if (enVoices.length === 0) return null;

  return (
    enVoices.find((v) => /google/i.test(v.name) && /en-in/i.test(v.lang)) ||
    enVoices.find((v) => /natural|neural|google/i.test(v.name) && /en-(in|us|gb)/i.test(v.lang)) ||
    enVoices.find((v) => /en-in/i.test(v.lang)) ||
    enVoices.find((v) => v.default) ||
    enVoices[0]
  );
}

export function useVoicePlayback() {
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [loadingMessageId, setLoadingMessageId] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const playSessionRef = useRef(0);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  // Cache binary audio Blob URLs by `${language}:${chunkText}` for instant replays & prefetch
  const chunkCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightCacheRef = useRef<Map<string, Promise<string>>>(new Map());

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    const loadVoices = () => {
      try {
        voicesRef.current = window.speechSynthesis.getVoices();
      } catch {
        voicesRef.current = [];
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, []);

  const stop = useCallback(() => {
    playSessionRef.current += 1;

    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech synthesis cancel errors
      }
    }
    setLoadingMessageId(null);
    setPlayingMessageId(null);
  }, []);

  const clearError = useCallback(() => {
    setPlaybackError(null);
  }, []);

  useEffect(() => {
    const cache = chunkCacheRef.current;
    return () => {
      stop();
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, [stop]);

  const fetchChunkWavUrl = useCallback(
    async (chunkText: string, language: LanguageCode, signal?: AbortSignal): Promise<string> => {
      const key = `${language}:${chunkText}`;
      const existing = chunkCacheRef.current.get(key);
      if (existing) return existing;

      const inFlight = inFlightCacheRef.current.get(key);
      if (inFlight) return inFlight;

      const promise = (async () => {
        const response = await fetch("/api/tts", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "audio/wav",
          },
          body: JSON.stringify({
            text: chunkText,
            language,
          }),
          signal,
        });

        if (!response.ok) {
          throw new Error(`TTS_STATUS_${response.status}`);
        }

        const contentType = response.headers.get("content-type") || "";
        let blob: Blob;
        if (contentType.includes("audio/")) {
          blob = await response.blob();
        } else {
          const data = (await response.json()) as { audioBase64?: string; mimeType?: string };
          if (!data.audioBase64) throw new Error("EMPTY_AUDIO");
          const binary = window.atob(data.audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
        }

        const url = URL.createObjectURL(blob);
        if (chunkCacheRef.current.size >= 40) {
          const firstKey = chunkCacheRef.current.keys().next().value;
          if (firstKey) {
            const oldUrl = chunkCacheRef.current.get(firstKey);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            chunkCacheRef.current.delete(firstKey);
          }
        }
        chunkCacheRef.current.set(key, url);
        return url;
      })();

      inFlightCacheRef.current.set(key, promise);
      try {
        return await promise;
      } finally {
        inFlightCacheRef.current.delete(key);
      }
    },
    [],
  );

  const playSingleBlobUrl = useCallback(
    (url: string, sessionId: number): Promise<void> => {
      return new Promise((resolve, reject) => {
        if (playSessionRef.current !== sessionId) {
          resolve();
          return;
        }
        const audio = new Audio(url);
        audioRef.current = audio;

        audio.onended = () => {
          if (audioRef.current === audio) audioRef.current = null;
          resolve();
        };

        audio.onerror = () => {
          if (audioRef.current === audio) audioRef.current = null;
          reject(new Error("AUDIO_PLAY_ERROR"));
        };

        audio.play().catch((err) => {
          if (audioRef.current === audio) audioRef.current = null;
          reject(err);
        });
      });
    },
    [],
  );

  const speakChunksInstantlyWithBrowser = useCallback(
    (
      messageId: string,
      chunks: string[],
      language: LanguageCode,
      voice: SpeechSynthesisVoice,
      sessionId: number,
    ): boolean => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;

      try {
        window.speechSynthesis.cancel();
        setLoadingMessageId(null);
        setPlayingMessageId(messageId);

        const speakAt = (idx: number) => {
          if (playSessionRef.current !== sessionId) return;
          if (idx >= chunks.length) {
            setPlayingMessageId((curr) => (curr === messageId ? null : curr));
            return;
          }

          const utterance = new SpeechSynthesisUtterance(chunks[idx]);
          utterance.voice = voice;
          utterance.lang = voice.lang || (language === "te" ? "te-IN" : "en-IN");
          utterance.rate = 1.0;

          utterance.onend = () => {
            if (playSessionRef.current !== sessionId) return;
            speakAt(idx + 1);
          };

          utterance.onerror = () => {
            if (playSessionRef.current !== sessionId) return;
            setPlayingMessageId((curr) => (curr === messageId ? null : curr));
          };

          window.speechSynthesis.speak(utterance);
        };

        speakAt(0);
        return true;
      } catch {
        return false;
      }
    },
    [],
  );

  // Quietly pre-warm only the tiny first sentence chunk on hover/focus when cloud TTS will be needed
  const prefetchFirstChunk = useCallback(
    (_messageId: string, rawText: string, language: LanguageCode) => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const latestVoices =
          voicesRef.current.length > 0
            ? voicesRef.current
            : window.speechSynthesis.getVoices();
        if (selectBestLocalVoice(latestVoices, language)) {
          // Local voice is already 0ms instant — no network prefetch needed
          return;
        }
      }

      const chunks = splitIntoSpeechChunks(rawText);
      if (chunks.length === 0) return;
      void fetchChunkWavUrl(chunks[0], language).catch(() => {});
    },
    [fetchChunkWavUrl],
  );

  const toggleSpeak = useCallback(
    async (messageId: string, rawText: string, language: LanguageCode) => {
      setPlaybackError(null);

      // Clicking Voice on the currently playing/loading message stops playback immediately
      if (playingMessageId === messageId || loadingMessageId === messageId) {
        stop();
        return;
      }

      stop();
      const sessionId = playSessionRef.current;

      const chunks = splitIntoSpeechChunks(rawText);
      if (chunks.length === 0) return;

      // Fast Path 1: Instant (< 50ms) zero-latency native voice when matching language voice is installed
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const latestVoices =
          voicesRef.current.length > 0
            ? voicesRef.current
            : window.speechSynthesis.getVoices();
        voicesRef.current = latestVoices;

        const matchedVoice = selectBestLocalVoice(latestVoices, language);
        if (matchedVoice) {
          const started = speakChunksInstantlyWithBrowser(
            messageId,
            chunks,
            language,
            matchedVoice,
            sessionId,
          );
          if (started) return;
        }
      }

      // Fast Path 2: Pipelined sentence-chunked Cloud AI WAV playback (short first chunk + parallel prefetch)
      const controller = new AbortController();
      abortRef.current = controller;
      setLoadingMessageId(messageId);

      try {
        // Kick off Chunk 1 immediately; start Chunk 2 in parallel so transition is seamless
        const firstPromise = fetchChunkWavUrl(chunks[0], language, controller.signal);
        const queuedPromises: Array<Promise<string>> = [firstPromise];
        for (let i = 1; i < chunks.length; i++) {
          queuedPromises.push(fetchChunkWavUrl(chunks[i], language, controller.signal));
        }

        const firstUrl = await firstPromise;
        if (playSessionRef.current !== sessionId) return;

        setLoadingMessageId(null);
        setPlayingMessageId(messageId);
        await playSingleBlobUrl(firstUrl, sessionId);

        for (let i = 1; i < queuedPromises.length; i++) {
          if (playSessionRef.current !== sessionId) return;
          const nextUrl = await queuedPromises[i];
          if (playSessionRef.current !== sessionId) return;
          await playSingleBlobUrl(nextUrl, sessionId);
        }

        if (playSessionRef.current === sessionId) {
          setPlayingMessageId(null);
        }
      } catch (err: unknown) {
        if (
          playSessionRef.current !== sessionId ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }

        // Graceful fallback to browser speechSynthesis even without exact voice match
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          try {
            window.speechSynthesis.cancel();
            const utt = new SpeechSynthesisUtterance(chunks.join(" "));
            utt.lang = language === "te" ? "te-IN" : "en-IN";
            utt.onend = () => {
              if (playSessionRef.current === sessionId) {
                setPlayingMessageId(null);
              }
            };
            setLoadingMessageId(null);
            setPlayingMessageId(messageId);
            window.speechSynthesis.speak(utt);
            return;
          } catch {
            // Fall through to error message
          }
        }

        setLoadingMessageId(null);
        setPlayingMessageId(null);
        setPlaybackError(
          language === "te"
            ? "వాయిస్ ప్లే చేయడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ ప్రయత్నించండి."
            : "Could not play voice right now. Please try again.",
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [
      fetchChunkWavUrl,
      loadingMessageId,
      playSingleBlobUrl,
      playingMessageId,
      speakChunksInstantlyWithBrowser,
      stop,
    ],
  );

  return {
    playingMessageId,
    loadingMessageId,
    playbackError,
    toggleSpeak,
    prefetchFirstChunk,
    stop,
    clearError,
  };
}
