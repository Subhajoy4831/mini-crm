const WINDOW_MS = 24 * 60 * 60 * 1000;

export function replyWindow(lastInboundAt: string | null, now = Date.now()): { open: boolean; label: string } {
  if (!lastInboundAt) return { open: false, label: "Reply window closed" };
  const opened = new Date(lastInboundAt).getTime();
  if (Number.isNaN(opened)) return { open: false, label: "Reply window closed" };
  const left = opened + WINDOW_MS - now;
  if (left <= 0) return { open: false, label: "Reply window closed" };
  const hours = Math.max(1, Math.ceil(left / (60 * 60 * 1000)));
  return { open: true, label: `Reply window open · ${hours}h left` };
}
