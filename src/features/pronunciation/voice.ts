import type { NodeContent } from '@/domain/content/schema';

/**
 * How a name can be heard (F-14, DR-40): a recording that comes with the content, or
 * else the voice of the device itself. A voice that works over a server of its
 * maker is never used: nothing the user looks at leaves the device (hard rule
 * 10). The use of the device's voice is our design (not observed).
 */
export type Source =
  | { readonly kind: 'recording'; readonly src: string }
  | { readonly kind: 'voice'; readonly voice: SpeechSynthesisVoice; readonly text: string };

const synthesis = (): SpeechSynthesis | undefined =>
  typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined;

/** An English voice that lives on the device, the preferred one first. */
export function localVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const english = voices.filter((voice) => voice.localService && /^en\b/i.test(voice.lang));
  return english.find((voice) => voice.default) ?? english[0] ?? null;
}

/** "Femur (Left)" is spoken as "Femur": the side is no part of the word. */
export const spokenName = (name: string): string => name.replace(/\s*\([^)]*\)\s*$/, '');

export function sourceOf(
  name: string,
  content: NodeContent | undefined,
  voices: readonly SpeechSynthesisVoice[],
): Source | null {
  const audio = content?.pronunciation?.audio;
  if (audio && !audio.placeholder) return { kind: 'recording', src: audio.src };
  const voice = localVoice(voices);
  return voice ? { kind: 'voice', voice, text: spokenName(name) } : null;
}

export const voicesNow = (): readonly SpeechSynthesisVoice[] => synthesis()?.getVoices() ?? [];

/** Browsers read the list of voices late, and say so with an event. */
export function onVoicesChange(listener: () => void): () => void {
  const speech = synthesis();
  if (!speech) return () => undefined;
  speech.addEventListener('voiceschanged', listener);
  return () => {
    speech.removeEventListener('voiceschanged', listener);
  };
}

let sounding: HTMLAudioElement | null = null;

export function silence(): void {
  sounding?.pause();
  sounding = null;
  synthesis()?.cancel();
}

/** Plays the name. `done` is called when it has ended, or when it could not be played. */
export function play(source: Source, done: (failed: boolean) => void): void {
  silence();
  if (source.kind === 'recording') {
    const audio = new Audio(source.src);
    sounding = audio;
    audio.addEventListener('ended', () => {
      done(false);
    });
    audio.play().catch((error: unknown) => {
      console.warn('The recording could not be played.', error);
      done(true);
    });
    return;
  }
  const utterance = new SpeechSynthesisUtterance(source.text);
  utterance.voice = source.voice;
  utterance.lang = source.voice.lang;
  // A name that is new to the listener is easier to follow a little slower.
  utterance.rate = 0.85;
  utterance.addEventListener('end', () => {
    done(false);
  });
  utterance.addEventListener('error', (event) => {
    done(event.error !== 'canceled' && event.error !== 'interrupted');
  });
  synthesis()?.speak(utterance);
}
