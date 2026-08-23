"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { AcpcLogo } from "@/components/acpc-logo";
import { Locale } from "@/lib/i18n";
import { HeroBlock } from "@/lib/site-content";

type AdaptiveHeroCoverProps = {
  hero: HeroBlock;
  locale: Locale;
};

type StaticHeroCoverProps = {
  hero: HeroBlock;
  locale: Locale;
  posterSrc?: string;
  alt?: string;
  className?: string;
};

const HERO_IMAGE_SRC = "/media/acpc-promo/hero-club-celebration.jpg";
const HERO_VIDEO_SRC = "/media/acpc-promo/hero-loop.mp4";

function HeroActions({ hero }: { hero: HeroBlock }) {
  return (
    <div className="cta-row">
      <Link className="button button-primary" href={hero.primaryCta.href}>
        {hero.primaryCta.label}
      </Link>
      <Link className="button button-secondary" href={hero.secondaryCta.href}>
        {hero.secondaryCta.label}
      </Link>
    </div>
  );
}

function BrandCircuitBackdrop({ locale }: { locale: Locale }) {
  return (
    <div className="hero-brand-visual" aria-hidden="true">
      <div className="hero-brand-castle">
        <AcpcLogo size="lg" />
      </div>

      <svg className="hero-circuit-svg" viewBox="0 0 1200 760">
        <path
          className="hero-circuit-line hero-circuit-line-primary"
          d="M104 612 H238 V520 H354 V430 H468 V332 H594"
          pathLength="100"
        />
        <path
          className="hero-circuit-line hero-circuit-line-secondary"
          d="M1096 142 H952 V226 H830 V318 H708 V424 H606"
          pathLength="100"
        />
        <path
          className="hero-circuit-line hero-circuit-line-accent"
          d="M206 156 H356 V246 H474 V344 H594 V488 H740 V600 H1002"
          pathLength="100"
        />
        <path
          className="hero-circuit-line hero-circuit-line-soft"
          d="M128 414 H274 V344 H396 V258 H514"
          pathLength="100"
        />
        <path
          className="hero-circuit-line hero-circuit-line-soft"
          d="M1088 502 H916 V430 H798 V342 H682"
          pathLength="100"
        />

        {[
          [104, 612],
          [238, 520],
          [354, 430],
          [594, 332],
          [1096, 142],
          [952, 226],
          [830, 318],
          [606, 424],
          [206, 156],
          [474, 344],
          [740, 600],
          [1002, 600]
        ].map(([cx, cy]) => (
          <circle className="hero-circuit-node" cx={cx} cy={cy} key={`${cx}-${cy}`} r="9" />
        ))}
      </svg>

      <div className="hero-brand-label">
        {locale === "ar" ? "CODE. SOLVE. GROW. IMPACT." : "CODE. SOLVE. GROW. IMPACT."}
      </div>
    </div>
  );
}

type NetworkInformation = {
  saveData?: boolean;
  effectiveType?: string;
};

// Only the genuinely tiny tiers. `effectiveType` is a rolling estimate of RTT
// and throughput, and Chrome routinely reports "3g" on a fast connection —
// especially early in a page load, which is exactly when this is read. Treating
// "3g" as slow is what withheld the clip from people on good links.
const SLOW_CONNECTIONS = ["slow-2g", "2g"];

/**
 * Decides whether this visit gets the hero clip, and reports when it is really
 * playing rather than merely requested.
 *
 * The previous attempt flipped the video's `src` on after hydration and trusted
 * `autoplay` to notice. Nothing ever crossfaded, so a visitor could not tell a
 * playing clip from its own first frame — which is precisely the bug report.
 * Two rules come out of that:
 *
 *   1. `play()` is called explicitly on `canplay`. The autoplay attribute is
 *      unreliable when the source is attached after mount.
 *   2. The image is only handed over on `playing` — the event that means frames
 *      are on screen. `canplay` can fire and then stall, which would flash the
 *      poster back.
 *
 * Data Saver and the slow-connection tiers never request the clip at all, and
 * neither does a visitor who asked for reduced motion.
 */
function useHeroClip() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [wanted, setWanted] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const connection = (navigator as Navigator & { connection?: NetworkInformation })
      .connection;

    // No Network Information API (Safari, Firefox) means we cannot measure, and
    // refusing everywhere we cannot measure would drop the clip for a large
    // share of visitors who can comfortably afford it.
    if (connection?.saveData) {
      return;
    }

    if (connection?.effectiveType && SLOW_CONNECTIONS.includes(connection.effectiveType)) {
      return;
    }

    // Ask for the clip only once the page has finished loading, so three
    // megabytes of decoration never compete with the fonts, the hero still, or
    // the rest of the route. That is what makes it safe to stop guessing about
    // bandwidth: on a slow link this is a background download nobody waits on,
    // and on a fast one it lands about a second in.
    let idle = 0;
    const request = () => {
      const schedule =
        window.requestIdleCallback ?? ((cb: IdleRequestCallback) => window.setTimeout(cb, 200));
      idle = schedule(() => setWanted(true)) as unknown as number;
    };

    if (document.readyState === "complete") {
      request();
      return () => window.cancelIdleCallback?.(idle);
    }

    window.addEventListener("load", request, { once: true });

    return () => {
      window.removeEventListener("load", request);
      window.cancelIdleCallback?.(idle);
    };
  }, []);

  // Browsers pause a background tab's media and do not consistently resume it.
  // Without this, switching away and back leaves a frozen frame on screen —
  // which is indistinguishable from the clip never having worked.
  useEffect(() => {
    if (!wanted) {
      return;
    }

    const resume = () => {
      if (!document.hidden) {
        void videoRef.current?.play().catch(() => undefined);
      }
    };

    document.addEventListener("visibilitychange", resume);
    return () => document.removeEventListener("visibilitychange", resume);
  }, [wanted]);

  return {
    videoRef,
    wanted,
    playing,
    onCanPlay: () => {
      // Rejected autoplay is not an error worth surfacing: the poster is
      // already the right thing to be looking at.
      void videoRef.current?.play().catch(() => undefined);
    },
    onPlaying: () => setPlaying(true)
  };
}

/**
 * The home hero: a 1920x1080 still that is in the server HTML and becomes the
 * LCP element, with an 11-second muted loop layered over it that fades in once
 * it is genuinely playing. Both share the same crop and the same colour filter,
 * so the handover is invisible — the clip even opens on the exact frame the
 * still uses.
 */
export function AdaptiveHeroCover({ hero, locale }: AdaptiveHeroCoverProps) {
  const clip = useHeroClip();

  return (
    <section className="hero-cover hero-cover-photo-shell">
      <div className="hero-cover-media">
        <Image
          alt={hero.title}
          className="hero-cover-poster"
          fill
          priority
          quality={82}
          sizes="100vw"
          src={HERO_IMAGE_SRC}
        />
        {clip.wanted ? (
          <video
            aria-hidden="true"
            className="hero-cover-video"
            data-ready={clip.playing}
            loop
            muted
            onCanPlay={clip.onCanPlay}
            onPlaying={clip.onPlaying}
            playsInline
            preload="auto"
            ref={clip.videoRef}
            src={HERO_VIDEO_SRC}
          />
        ) : null}
        <BrandCircuitBackdrop locale={locale} />
      </div>

      <div className="hero-cover-overlay" />

      <div className="hero-cover-inner">
        <div className="hero-cover-panel">
          <h1>{hero.title}</h1>
          <p className="hero-text hero-cover-text">{hero.description}</p>
          <HeroActions hero={hero} />
        </div>
      </div>
    </section>
  );
}

export function StaticHeroCover({
  hero,
  locale,
  posterSrc,
  alt,
  className
}: StaticHeroCoverProps) {
  const coverClassName = [
    "hero-cover",
    posterSrc ? "hero-cover-static" : "hero-cover-brand",
    className
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={coverClassName}>
      <div className="hero-cover-media">
        {posterSrc ? (
          <Image
            alt={alt ?? hero.title}
            className="hero-cover-poster"
            fill
            priority
            sizes="100vw"
            src={posterSrc}
          />
        ) : (
          <BrandCircuitBackdrop locale={locale} />
        )}
      </div>

      <div className="hero-cover-overlay" />

      <div className="hero-cover-inner">
        <div className="hero-cover-panel">
          <h1>{hero.title}</h1>
          <p className="hero-text hero-cover-text">{hero.description}</p>
          <HeroActions hero={hero} />
        </div>
      </div>
    </section>
  );
}
