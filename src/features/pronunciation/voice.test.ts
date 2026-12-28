import { describe, expect, it } from 'vitest';
import type { NodeContent } from '@/domain/content/schema';
import { localVoice, sourceOf, spokenName } from './voice';

const voice = (name: string, lang: string, local: boolean, isDefault = false) =>
  ({ name, lang, localService: local, default: isDefault, voiceURI: name }) as SpeechSynthesisVoice;

describe('the voice a name is spoken with', () => {
  it('is an English one that lives on the device', () => {
    const voices = [
      voice('Far', 'en-US', false, true),
      voice('Hans', 'de-DE', true),
      voice('Near', 'en-GB', true),
    ];
    expect(localVoice(voices)?.name).toBe('Near');
  });

  it('is never one that works over a server of its maker', () => {
    expect(localVoice([voice('Far', 'en-US', false)])).toBeNull();
    expect(sourceOf('Femur (Left)', undefined, [voice('Far', 'en-US', false)])).toBeNull();
  });

  it('is the preferred one where there are several', () => {
    const voices = [voice('One', 'en-US', true), voice('Two', 'en-GB', true, true)];
    expect(localVoice(voices)?.name).toBe('Two');
  });
});

describe('what is played', () => {
  it('is the name without the side', () => {
    expect(spokenName('Femur (Left)')).toBe('Femur');
    expect(spokenName('First Rib')).toBe('First Rib');
  });

  it('is a recording where there is a real one, and never the stand-in', () => {
    const near = voice('Near', 'en-GB', true);
    const withAudio = (placeholder: boolean) =>
      ({
        pronunciation: { audio: { src: '/a.mp3', mimeType: 'audio/mpeg', placeholder } },
      }) as unknown as NodeContent;
    expect(sourceOf('Femur', withAudio(false), [near])).toEqual({
      kind: 'recording',
      src: '/a.mp3',
    });
    expect(sourceOf('Femur', withAudio(true), [near])).toMatchObject({ kind: 'voice' });
  });
});
