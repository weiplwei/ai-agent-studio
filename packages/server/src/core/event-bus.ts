import { EventEmitter } from 'node:events';
import type { StudioEvent } from '@studio/shared';

export class StudioEventBus extends EventEmitter {
  private readonly seenKeys = new Set<string>();
  private readonly keyQueue: string[] = [];
  private readonly maxKeys: number;

  constructor(maxKeys = 6000) {
    super();
    this.maxKeys = maxKeys;
  }

  publish(event: StudioEvent): boolean {
    if (event.dedupeKey && this.seenKeys.has(event.dedupeKey)) {
      return false;
    }
    if (event.dedupeKey) {
      this.seenKeys.add(event.dedupeKey);
      this.keyQueue.push(event.dedupeKey);
      if (this.keyQueue.length > this.maxKeys) {
        const oldest = this.keyQueue.shift();
        if (oldest) this.seenKeys.delete(oldest);
      }
    }
    this.emit('studio_event', event);
    return true;
  }
}
