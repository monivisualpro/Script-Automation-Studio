/**
 * Reads a Server-Sent-Events response (`data: {json}` lines) and calls `onEvent` for every parsed event.
 * Handles CRLF, events split across network chunks and a last event without a trailing blank line.
 */
export async function readSseEvents(
  res: Response,
  onEvent: (event: any) => void,
  signal?: AbortSignal
): Promise<void> {
  if (!res.body) throw new Error("The server sent an empty response.");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleLine = (raw: string) => {
    const line = raw.trim();
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    let parsed: any;
    try {
      parsed = JSON.parse(payload);
    } catch {
      return; // partial / non-JSON line
    }
    onEvent(parsed);
  };

  while (true) {
    if (signal?.aborted) {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      break;
    }
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const l of lines) handleLine(l);
  }
  if (buffer.trim()) handleLine(buffer);
}
