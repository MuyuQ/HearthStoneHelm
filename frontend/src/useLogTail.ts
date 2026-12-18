import { useCallback, useEffect, useRef, useState } from 'react';
import type { LogPage } from './types';

type ReadLogPage<T> = (seq: number, streamId: string, signal: AbortSignal) => Promise<LogPage<T>>;

export function useLogTail<T>(readPage: ReadLogPage<T>, enabled: boolean, interval: number, limit: number) {
  const [lines, setLines] = useState<T[]>([]);
  const cursor = useRef({ seq: 0, streamId: '' });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: number | undefined;

    const readNext = async () => {
      let delay = interval;
      try {
        const before = cursor.current;
        const page = await readPage(before.seq, before.streamId, controller.signal);
        if (controller.signal.aborted || !Array.isArray(page.lines) || !Number.isFinite(page.seq)) return;
        const streamId = page.stream_id ?? before.streamId;
        const reset = streamId !== before.streamId || page.seq < before.seq;
        cursor.current = { seq: page.seq < before.seq && page.stream_id === undefined ? 0 : page.seq, streamId };
        if (reset || page.lines.length) {
          const incoming = page.lines.slice(-limit);
          setLines(previous => {
            if (reset || incoming.length === limit) return incoming;
            return [...previous.slice(-(limit - incoming.length)), ...incoming];
          });
        }
        if (page.has_more) delay = 100;
      } catch {
        // Keep the last visible lines through a transient disconnect.
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(readNext, delay);
      }
    };

    void readNext();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [enabled, interval, limit, readPage]);

  const clear = useCallback(() => setLines([]), []);
  return { lines, clear, streamId: cursor.current.streamId };
}
