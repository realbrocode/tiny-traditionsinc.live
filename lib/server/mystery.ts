import 'server-only';
import storyJson from '@/content/murder-mystery.json';
import type { Story } from '../games/mysteryStory';

/** The full Murder at the North Pole story, secrets and solution included. Server only. */
export function loadStory(): Story {
  return storyJson as unknown as Story;
}
