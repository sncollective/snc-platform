import "@vidstack/react/player/styles/base.css";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";

import type { PlayerSrc } from "@vidstack/react";

import { useVidstackModules } from "../../hooks/use-vidstack-modules.js";
import { configureFirstPartyHls } from "../../lib/vidstack-hls.js";
import { formatCaptionLabel } from "../../lib/captions.js";
import styles from "./video-player.module.css";

// ── Public Types ──

export interface VideoPlayerProps {
  readonly src: string;
  readonly poster?: string;
  readonly mimeType?: string;
  readonly captionsUrl?: string;
  readonly captionsLanguage?: string;
}

// ── Public API ──

/** Vidstack-powered video player with dynamic import for SSR safety. */
export function VideoPlayer({ src, poster, mimeType, captionsUrl, captionsLanguage }: VideoPlayerProps) {
  const modules = useVidstackModules();

  if (modules === null) {
    return <div className={styles.skeleton} />;
  }

  const { isHLSProvider, MediaPlayer, MediaProvider, Track } = modules.core;
  const { DefaultVideoLayout, defaultLayoutIcons } = modules.layouts;

  return (
    <div className={styles.wrapper}>
      <MediaPlayer
        src={
          (mimeType !== undefined ? { src, type: mimeType } : src) as PlayerSrc
        }
        aspectRatio="16/9"
        crossOrigin=""
        onProviderChange={(provider) => configureFirstPartyHls(provider, isHLSProvider)}
        {...(poster !== undefined ? { poster } : {})}
      >
        <MediaProvider>
          {captionsUrl !== undefined && (
            <Track
              src={captionsUrl}
              kind="captions"
              label={formatCaptionLabel(captionsLanguage)}
              lang={captionsLanguage ?? "en"}
              default={false}
            />
          )}
        </MediaProvider>
        <DefaultVideoLayout icons={defaultLayoutIcons} />
      </MediaPlayer>
    </div>
  );
}
