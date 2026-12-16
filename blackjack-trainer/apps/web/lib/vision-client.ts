/**
 * Phase 5 skeleton: the browser side of the vision service's WebSocket (`services/vision`, /stream).
 * A camera page will send each captured frame as a PNG or JPEG and receive that frame's detections.
 * Still to build on top: the camera page, the card tracker, and tap-to-correct.
 */

export const DEFAULT_VISION_URL = 'ws://127.0.0.1:8000/stream';

export interface VisionDetection {
  label: string;
  confidence: number;
  box: { x1: number; y1: number; x2: number; y2: number };
}

export type VisionReply = { frame: number; detections: VisionDetection[] } | { frame: number; error: string };

/** Parse one reply from the service, rejecting anything that is not a frame result or a frame error. */
export function parseReply(data: string): VisionReply {
  const raw: unknown = JSON.parse(data);
  if (typeof raw !== 'object' || raw === null || typeof (raw as { frame?: unknown }).frame !== 'number') {
    throw new Error('Not a vision reply');
  }
  const reply = raw as { frame: number; detections?: unknown; error?: unknown };
  if (typeof reply.error === 'string') return { frame: reply.frame, error: reply.error };
  if (Array.isArray(reply.detections)) return { frame: reply.frame, detections: reply.detections as VisionDetection[] };
  throw new Error('Vision reply has neither detections nor an error');
}

export interface VisionConnection {
  send(frame: Blob): void;
  close(): void;
}

/** Open the stream; `onReply` gets each frame's detections, `onError` connection and parse failures. */
export function connectVision(
  onReply: (reply: VisionReply) => void,
  onError: (error: Error) => void,
  url = DEFAULT_VISION_URL,
): VisionConnection {
  const socket = new WebSocket(url);
  socket.binaryType = 'blob';
  socket.onmessage = (event) => {
    try {
      onReply(parseReply(String(event.data)));
    } catch (error) {
      onError(error as Error);
    }
  };
  socket.onerror = () => onError(new Error(`Cannot reach the vision service at ${url}`));
  return {
    send: (frame) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(frame);
    },
    close: () => socket.close(),
  };
}
