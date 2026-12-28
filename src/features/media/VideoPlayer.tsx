import clsx from 'clsx';
import {
  Captions,
  CaptionsOff,
  Gauge,
  Pause,
  Play,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { IconButton } from '@/design-system';
import type { MediaItem } from '@/domain/content/schema';
import { clock, mediaItem } from './media';
import styles from './VideoPlayer.module.css';
import { usePlayerStore } from './playerStore';

const SPEEDS = [
  { rate: 0.5, label: '0.5' },
  { rate: 1, label: '1 (Normal)' },
  { rate: 1.5, label: '1.5' },
  { rate: 2, label: '2.0' },
] as const;

/** How long the bar stays after the pointer has come to rest. Ours: not measured. */
const BAR_STAYS_MS = 2800;
/** Seconds that an arrow key moves the video. */
const JUMP = 5;

/** The player, over whatever page the video was opened from. */
export function VideoPlayer() {
  const mediaId = usePlayerStore((state) => state.mediaId);
  const close = usePlayerStore((state) => state.close);
  const opener = useRef<HTMLElement | null>(null);
  const item = mediaId === null ? undefined : mediaItem(mediaId);
  return (
    <Dialog.Root
      open={item !== undefined}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Content
          className={styles.player}
          data-modal=""
          aria-describedby={undefined}
          onEscapeKeyDown={(event) => {
            event.stopPropagation();
          }}
          onOpenAutoFocus={() => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
        >
          {item ? <PlayerScreen key={item.id} item={item} /> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * As observed in the reference (F-25, INT-066, ADD-106): the video fills the
 * window and starts by itself; the bar at the bottom comes with the pointer
 * and goes again; in it the name in the middle over the controls: speed, play
 * or pause, the time, the line, the length, the volume and the captions. The
 * speeds open as a second row.
 *
 * Ours: the keys (space plays and pauses, the arrows jump), a click on the
 * picture plays and pauses, and the bar stays while the video rests or while
 * the keyboard is in it, so that nobody has to look for it.
 */
function PlayerScreen({ item }: { item: MediaItem }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(item.durationSeconds ?? 0);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const [speeds, setSpeeds] = useState(false);
  const [captions, setCaptions] = useState(false);
  const [near, setNear] = useState(true);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stir = (): void => {
    setNear(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setNear(false);
    }, BAR_STAYS_MS);
  };
  useEffect(() => {
    timer.current = setTimeout(() => {
      setNear(false);
    }, BAR_STAYS_MS);
    return () => {
      clearTimeout(timer.current);
    };
  }, []);

  // The captions are part of the video; only whether they are shown is ours to say.
  useEffect(() => {
    const track = videoRef.current?.textTracks[0];
    if (track) track.mode = captions ? 'showing' : 'hidden';
  }, [captions]);

  const toggle = (): void => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      // A browser may refuse to start a video by itself; the play button is there then.
      video.play().catch(() => undefined);
    } else video.pause();
  };
  const goTo = (seconds: number): void => {
    const video = videoRef.current;
    if (!video) return;
    const end = Number.isFinite(video.duration) ? video.duration : length;
    video.currentTime = Math.min(end, Math.max(0, seconds));
    setTime(video.currentTime);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    stir();
    const target = event.target as HTMLElement;
    // A slider and a button use these keys themselves.
    if (target instanceof HTMLInputElement) return;
    if (event.key === ' ' && !(target instanceof HTMLButtonElement)) {
      event.preventDefault();
      toggle();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      goTo((videoRef.current?.currentTime ?? 0) + (event.key === 'ArrowRight' ? JUMP : -JUMP));
    }
  };

  const shown = near || !playing || speeds;
  const VolumeIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    // The keys work wherever the keyboard is in the player.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className={styles.screen} onPointerMove={stir} onKeyDown={onKeyDown} data-bar={shown}>
      <Dialog.Title className="visually-hidden">{`Video: ${item.title}`}</Dialog.Title>
      {/* A click does what the play button does. The captions are in the list of tracks inside,
          where the linter does not see them. */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={videoRef}
        className={styles.video}
        src={item.src}
        poster={item.poster}
        autoPlay
        playsInline
        onClick={toggle}
        onPlay={() => {
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
        }}
        onTimeUpdate={(event) => {
          setTime(event.currentTarget.currentTime);
        }}
        onLoadedMetadata={(event) => {
          if (Number.isFinite(event.currentTarget.duration))
            setLength(event.currentTarget.duration);
          const track = event.currentTarget.textTracks[0];
          if (track) track.mode = captions ? 'showing' : 'hidden';
        }}
        onError={() => {
          setFailed(true);
        }}
      >
        {item.captions.map((track) => (
          <track
            key={track.src}
            kind="captions"
            src={track.src}
            srcLang={track.language}
            label={track.label}
          />
        ))}
      </video>
      {failed ? (
        <p className={styles.failed} role="alert">
          This video could not be played.
        </p>
      ) : null}
      <Dialog.Close asChild>
        <IconButton label="Close the video" size="lg" icon={<X />} className={styles.close} />
      </Dialog.Close>
      <div className={styles.bar}>
        <p className={styles.title} aria-hidden="true">
          {item.title}
        </p>
        <div className={styles.controls} role="group" aria-label="Controls of the video">
          <IconButton
            label="Speed"
            icon={<Gauge />}
            aria-expanded={speeds}
            onClick={() => {
              setSpeeds(!speeds);
            }}
          />
          <IconButton
            label={playing ? 'Pause' : 'Play'}
            icon={playing ? <Pause /> : <Play />}
            onClick={toggle}
          />
          <span className={styles.time}>{clock(time)}</span>
          <input
            type="range"
            className={styles.line}
            aria-label="Place in the video"
            aria-valuetext={`${clock(time)} of ${clock(length)}`}
            min={0}
            max={Math.max(length, 0.1)}
            step={0.1}
            value={Math.min(time, length)}
            onChange={(event) => {
              goTo(Number(event.target.value));
            }}
          />
          <span className={styles.time}>{clock(length)}</span>
          <IconButton
            label={volume === 0 ? 'Sound on' : 'Sound off'}
            icon={<VolumeIcon />}
            onClick={() => {
              const next = volume === 0 ? 1 : 0;
              if (videoRef.current) videoRef.current.volume = next;
              setVolume(next);
            }}
          />
          <input
            type="range"
            className={clsx(styles.line, styles.volume)}
            aria-label="Volume"
            aria-valuetext={`${Math.round(volume * 100)} %`}
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (videoRef.current) videoRef.current.volume = next;
              setVolume(next);
            }}
          />
          <IconButton
            label="Captions"
            icon={captions ? <Captions /> : <CaptionsOff />}
            aria-pressed={captions}
            onClick={() => {
              setCaptions(!captions);
            }}
          />
        </div>
        {speeds ? (
          <div className={styles.speeds} role="group" aria-label="Speed">
            {SPEEDS.map((speed) => (
              <button
                key={speed.rate}
                type="button"
                className={styles.speed}
                aria-pressed={rate === speed.rate}
                onClick={() => {
                  if (videoRef.current) videoRef.current.playbackRate = speed.rate;
                  setRate(speed.rate);
                }}
              >
                {speed.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
