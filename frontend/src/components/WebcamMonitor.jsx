import { useEffect, useRef } from 'react';

export default function WebcamMonitor({ videoRef, enabled }) {
  const streamRef = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (err) {
        console.error('Camera permission denied or unavailable:', err);
      }
    })();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks()?.forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [enabled, videoRef]);

  return (
    <video
      ref={videoRef}
      className="webcam"
      muted
      playsInline
      aria-label="Local webcam preview (frames are not stored or transmitted)"
    />
  );
}
