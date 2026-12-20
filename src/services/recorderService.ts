export interface ActiveRecordingSession {
  stop: () => Promise<{ blob: Blob; mimeType: string }>;
  cancel: () => void;
}

const MIME_CANDIDATES = [
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
];

export function isRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
  );
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

export async function startVoiceRecording(
  maxDurationMs = 6000,
  onAutoStop?: (result: { blob: Blob; mimeType: string }) => void,
  onTick?: (elapsedMs: number) => void,
): Promise<ActiveRecordingSession> {
  if (!isRecordingSupported()) {
    throw new Error('当前环境不支持录音（请在手机 HTTPS 网址下使用）');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickSupportedMimeType();
  const chunks: BlobPart[] = [];
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

  let settled = false;
  let timerId: number | undefined;
  let tickId: number | undefined;
  const startedAt = Date.now();
  let resolveStop: ((result: { blob: Blob; mimeType: string }) => void) | undefined;

  const stopTracks = () => {
    stream.getTracks().forEach((track) => track.stop());
  };

  const clearTimers = () => {
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      timerId = undefined;
    }
    if (tickId !== undefined) {
      window.clearInterval(tickId);
      tickId = undefined;
    }
  };

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  const stopPromise = new Promise<{ blob: Blob; mimeType: string }>((resolve) => {
    resolveStop = resolve;
  });

  recorder.onstop = () => {
    clearTimers();
    stopTracks();
    const finalMime = recorder.mimeType || mimeType || 'audio/webm';
    const blob = new Blob(chunks, { type: finalMime });
    const result = { blob, mimeType: finalMime };
    if (!settled) {
      settled = true;
      resolveStop?.(result);
    }
  };

  recorder.start();

  if (onTick) {
    tickId = window.setInterval(() => {
      onTick(Math.min(maxDurationMs, Date.now() - startedAt));
    }, 100);
  }

  timerId = window.setTimeout(() => {
    if (recorder.state === 'recording') {
      recorder.stop();
      void stopPromise.then((res) => onAutoStop?.(res));
    }
  }, maxDurationMs);

  return {
    stop: async () => {
      clearTimers();
      if (recorder.state === 'recording') {
        recorder.stop();
      } else if (!settled) {
        stopTracks();
        settled = true;
        resolveStop?.({
          blob: new Blob(chunks, { type: mimeType || 'audio/webm' }),
          mimeType: mimeType || 'audio/webm',
        });
      }
      return stopPromise;
    },
    cancel: () => {
      clearTimers();
      settled = true;
      if (recorder.state === 'recording') {
        recorder.onstop = () => stopTracks();
        recorder.stop();
      } else {
        stopTracks();
      }
    },
  };
}
