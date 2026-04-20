import { useEffect, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

/**
 * MediaPipe FaceLandmarker wrapper.
 * Emits smoothed, hysteresis-guarded signals so the UI and scoring layer
 * don't react to every noisy frame:
 *
 *   facePresent        — >60% of recent frames show a face
 *   lookingAway        — sustained gaze-off, not a momentary glance
 *   headTurned         — head yaw/pitch beyond natural range
 *   blinkRate          — blinks per minute (rising-edge counted)
 *   yawns              — count of sustained jaw-open events
 *   drowsyCount        — count of sustained eye-closure events (> 1s)
 *   headTurnedRatio    — share of last 60s where the head was turned
 *
 * No frames ever leave the device; all numbers computed on-device.
 */

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';

const BLINK_THRESHOLD = 0.4;
const GAZE_THRESHOLD = 0.4;
const JAW_OPEN_THRESHOLD = 0.55;
const YAW_DEG_THRESHOLD = 22;
const PITCH_DEG_THRESHOLD = 18;

const PRESENCE_BUFFER = 30;          // ~1s at 30fps
const GAZE_BUFFER = 30;
const HEAD_BUFFER = 30;
const PRESENCE_RATIO = 0.6;
const GAZE_RATIO = 0.6;
const HEAD_RATIO = 0.5;

const SUSTAINED_YAWN_MS = 1500;
const SUSTAINED_CLOSURE_MS = 1000;
const LOOKAWAY_MIN_GAP_MS = 1500;

async function createLandmarker() {
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: MODEL_URL,
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
  });
}

function pushBuffer(ref, value, cap) {
  ref.current.push(value);
  if (ref.current.length > cap) ref.current.shift();
}

function ratio(buffer, predicate) {
  if (!buffer.length) return 0;
  let hits = 0;
  for (const v of buffer) if (predicate(v)) hits += 1;
  return hits / buffer.length;
}

/**
 * Extract head yaw (Y axis) and pitch (X axis) from a MediaPipe
 * facial transformation matrix (column-major float32[16]).
 * Returns degrees.
 */
function extractHeadPose(matrixData) {
  if (!matrixData || matrixData.length < 12) return { yaw: 0, pitch: 0 };
  const m = matrixData;
  // Column-major 4x4: m[0..2]=col0, m[4..6]=col1, m[8..10]=col2
  const sy = Math.sqrt(m[0] * m[0] + m[1] * m[1]);
  let yaw, pitch;
  if (sy > 1e-6) {
    pitch = Math.atan2(m[6], m[10]);
    yaw = Math.atan2(-m[2], sy);
  } else {
    pitch = Math.atan2(-m[9], m[5]);
    yaw = Math.atan2(-m[2], sy);
  }
  return {
    yaw: (yaw * 180) / Math.PI,
    pitch: (pitch * 180) / Math.PI,
  };
}

export function useFaceDetection(videoRef, enabled) {
  const [state, setState] = useState({
    facePresent: false,
    lookingAway: false,
    headTurned: false,
    blinkRate: 0,
    yawns: 0,
    drowsyCount: 0,
    headTurnedRatio: 0,
    yaw: 0,
    pitch: 0,
    ready: false,
    error: null,
  });

  const landmarkerRef = useRef(null);
  const rafRef = useRef(null);

  const presenceBuf = useRef([]);
  const gazeBuf = useRef([]);
  const headBuf = useRef([]);
  const blinkTimestampsRef = useRef([]);
  const wasBlinkingRef = useRef(false);
  const wasGazeOffRef = useRef(false);
  const lastLookAwayTsRef = useRef(0);
  const jawOpenSinceRef = useRef(0);
  const eyeClosedSinceRef = useRef(0);
  const yawnCountRef = useRef(0);
  const drowsyCountRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const reset = () => {
      presenceBuf.current = [];
      gazeBuf.current = [];
      headBuf.current = [];
      blinkTimestampsRef.current = [];
      wasBlinkingRef.current = false;
      wasGazeOffRef.current = false;
      lastLookAwayTsRef.current = 0;
      jawOpenSinceRef.current = 0;
      eyeClosedSinceRef.current = 0;
      yawnCountRef.current = 0;
      drowsyCountRef.current = 0;
      lastVideoTimeRef.current = -1;
    };
    reset();

    (async () => {
      try {
        const lm = await createLandmarker();
        if (cancelled) {
          lm.close?.();
          return;
        }
        landmarkerRef.current = lm;
        setState((s) => ({ ...s, ready: true, error: null }));
        rafRef.current = requestAnimationFrame(loop);
      } catch (err) {
        setState((s) => ({ ...s, error: err?.message || 'Model failed to load' }));
      }
    })();

    const loop = () => {
      const video = videoRef.current;
      const lm = landmarkerRef.current;

      if (!video || !lm || video.readyState < 2 || video.currentTime === lastVideoTimeRef.current) {
        rafRef.current = requestAnimationFrame(loop);
        return;
      }
      lastVideoTimeRef.current = video.currentTime;

      const now = performance.now();
      let result;
      try {
        result = lm.detectForVideo(video, now);
      } catch (_e) {
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      const face = result.faceLandmarks?.[0];
      const blend = result.faceBlendshapes?.[0]?.categories ?? [];
      const matrix = result.facialTransformationMatrixes?.[0]?.data;

      if (!face) {
        pushBuffer(presenceBuf, 0, PRESENCE_BUFFER);
        pushBuffer(gazeBuf, 0, GAZE_BUFFER);
        pushBuffer(headBuf, 0, HEAD_BUFFER);
        eyeClosedSinceRef.current = 0;
        jawOpenSinceRef.current = 0;
      } else {
        const get = (name) => blend.find((c) => c.categoryName === name)?.score ?? 0;

        const blinkMean = (get('eyeBlinkLeft') + get('eyeBlinkRight')) / 2;
        const blinking = blinkMean > BLINK_THRESHOLD;

        if (blinking && !wasBlinkingRef.current) {
          blinkTimestampsRef.current.push(now);
          blinkTimestampsRef.current = blinkTimestampsRef.current.filter((t) => now - t < 60_000);
        }
        wasBlinkingRef.current = blinking;

        if (blinkMean > 0.75) {
          if (eyeClosedSinceRef.current === 0) eyeClosedSinceRef.current = now;
          else if (now - eyeClosedSinceRef.current >= SUSTAINED_CLOSURE_MS) {
            drowsyCountRef.current += 1;
            eyeClosedSinceRef.current = now + 10_000;
          }
        } else {
          eyeClosedSinceRef.current = 0;
        }

        const jawOpen = get('jawOpen');
        if (jawOpen > JAW_OPEN_THRESHOLD) {
          if (jawOpenSinceRef.current === 0) jawOpenSinceRef.current = now;
          else if (now - jawOpenSinceRef.current >= SUSTAINED_YAWN_MS) {
            yawnCountRef.current += 1;
            jawOpenSinceRef.current = now + 10_000;
          }
        } else {
          jawOpenSinceRef.current = 0;
        }

        const gazeScore = Math.max(
          get('eyeLookOutLeft'),
          get('eyeLookOutRight'),
          get('eyeLookInLeft'),
          get('eyeLookInRight'),
          get('eyeLookUpLeft'),
          get('eyeLookUpRight'),
          get('eyeLookDownLeft'),
          get('eyeLookDownRight'),
        );
        const gazeOff = gazeScore > GAZE_THRESHOLD;

        const { yaw, pitch } = extractHeadPose(matrix);
        const headTurnedNow =
          Math.abs(yaw) > YAW_DEG_THRESHOLD || Math.abs(pitch) > PITCH_DEG_THRESHOLD;

        pushBuffer(presenceBuf, 1, PRESENCE_BUFFER);
        pushBuffer(gazeBuf, gazeOff ? 1 : 0, GAZE_BUFFER);
        pushBuffer(headBuf, headTurnedNow ? 1 : 0, HEAD_BUFFER);
      }

      const facePresent = ratio(presenceBuf.current, (v) => v === 1) >= PRESENCE_RATIO;
      const lookingAway =
        facePresent && ratio(gazeBuf.current, (v) => v === 1) >= GAZE_RATIO;
      const headTurnedRatioVal = ratio(headBuf.current, (v) => v === 1);
      const headTurned = facePresent && headTurnedRatioVal >= HEAD_RATIO;

      if (lookingAway && !wasGazeOffRef.current && now - lastLookAwayTsRef.current > LOOKAWAY_MIN_GAP_MS) {
        lastLookAwayTsRef.current = now;
      }
      wasGazeOffRef.current = lookingAway;

      const { yaw, pitch } = face ? extractHeadPose(matrix) : { yaw: 0, pitch: 0 };

      setState((s) => ({
        ...s,
        facePresent,
        lookingAway,
        headTurned,
        headTurnedRatio: headTurnedRatioVal,
        blinkRate: blinkTimestampsRef.current.length,
        yawns: yawnCountRef.current,
        drowsyCount: drowsyCountRef.current,
        yaw: Math.round(yaw),
        pitch: Math.round(pitch),
      }));

      rafRef.current = requestAnimationFrame(loop);
    };

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      landmarkerRef.current?.close?.();
      landmarkerRef.current = null;
    };
  }, [enabled, videoRef]);

  return state;
}
