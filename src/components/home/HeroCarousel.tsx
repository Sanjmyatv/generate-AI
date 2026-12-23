"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Chevron } from "@/components/Chevron";
import { LazyVideo } from "@/components/LazyVideo";

const VIDEO_EXT = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;
const TURN_MS = 6000;

export interface HeroSlide {
  id: string;
  href: string;
  title: string;
  subtitle: string;
  media: string | null;
  poster: string | null;
  /** The golden 2027 Zodiac slide (no media: a drawn card). */
  gold?: boolean;
}

function Media({ slide, active }: { slide: HeroSlide; active: boolean }) {
  if (slide.gold) {
    return (
      <div className="absolute inset-0 bg-[radial-gradient(120%_140%_at_80%_0%,rgba(247,210,122,0.45),rgba(80,40,140,0.55)_45%,rgba(8,4,24,0.95)_80%)]">
        <span className="text-gold absolute right-[6%] top-1/2 -translate-y-1/2 text-[clamp(64px,10vw,150px)] font-semibold leading-none tracking-[-0.05em]">
          2027
        </span>
      </div>
    );
  }
  if (slide.media && VIDEO_EXT.test(slide.media)) {
    return <LazyVideo src={slide.media} poster={slide.poster} label={slide.title} playing={active} fill />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={slide.media ?? "/brand/feature-panel.jpg"} alt="" className="absolute inset-0 size-full object-cover" />;
}

/**
 * The home page's compact hero: a row of wide cards, the middle one large and playing, its neighbours tilted back
 * on either side. It turns every few seconds (paused while the pointer is over it), with arrows on the sides and a
 * swipe on phones. Much shorter than a classic hero, so the templates start higher up the page.
 */
export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  /** Set by a swipe, so the tap that ends it does not also open or move a card. */
  const swiped = useRef(false);
  const count = slides.length;
  const go = (step: number) => setIndex((i) => (i + step + count) % count);

  useEffect(() => {
    if (paused || count < 2) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), TURN_MS);
    return () => clearTimeout(timer);
  }, [index, paused, count]);

  if (count === 0) return null;

  // Position of each slide relative to the current one: -1 left, 0 centre, 1 right; others hidden behind.
  const offset = (i: number) => {
    let d = i - index;
    if (d > count / 2) d -= count;
    if (d < -count / 2) d += count;
    return d;
  };

  return (
    <div
      // pan-y: the browser keeps vertical scrolling, sideways swipes come here.
      className="relative mx-auto h-[clamp(210px,26vw,360px)] w-full max-w-[1400px] touch-pan-y select-none [perspective:1400px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        setPaused(false);
        if (start === null) return;
        const dx = e.changedTouches[0].clientX - start;
        if (Math.abs(dx) > 40) {
          swiped.current = true;
          go(dx < 0 ? 1 : -1);
          setTimeout(() => (swiped.current = false), 350);
        }
      }}
      aria-roledescription="carousel"
    >
      {slides.map((slide, i) => {
        const d = offset(i);
        const visible = Math.abs(d) <= 1;
        const centre = d === 0;
        // The centre card is wide; the side ones sit behind it, turned toward the middle.
        const transform = centre
          ? "translateX(-50%) translateZ(0) rotateY(0deg) scale(1)"
          : `translateX(calc(-50% + ${d * 62}%)) translateZ(-120px) rotateY(${d * -14}deg) scale(0.84)`;
        return (
          <Link
            key={slide.id}
            href={slide.href}
            aria-hidden={!visible}
            tabIndex={visible ? 0 : -1}
            onClick={(e) => {
              if (swiped.current) {
                e.preventDefault();
                return;
              }
              // A side card first comes to the centre; the centre one opens.
              if (!centre) {
                e.preventDefault();
                go(d);
              }
            }}
            className={`absolute left-1/2 top-0 block h-full w-[min(82vw,640px)] overflow-hidden rounded-[22px] border transition-[transform,opacity,filter] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] md:w-[min(46vw,640px)] ${
              slide.gold ? "border-amber-200/45" : "border-white/12"
            } ${centre ? "z-20 shadow-[0_30px_80px_rgba(0,0,0,0.6)]" : visible ? "z-10 opacity-70 brightness-75" : "pointer-events-none z-0 opacity-0"}`}
            style={{ transform }}
          >
            <Media slide={slide} active={centre} />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pb-3.5 pt-12 sm:px-5 sm:pb-4">
              <span className={`block truncate text-[16px] font-semibold sm:text-[19px] ${slide.gold ? "text-gold" : "text-white"}`}>{slide.title}</span>
              <span className="block truncate text-[12px] text-white/70 sm:text-[13px]">{slide.subtitle}</span>
            </span>
          </Link>
        );
      })}

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Өмнөх"
            onClick={() => go(-1)}
            className="absolute left-1 top-1/2 z-30 hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur hover:bg-black/70 md:grid lg:left-6"
          >
            <Chevron dir="left" />
          </button>
          <button
            type="button"
            aria-label="Дараах"
            onClick={() => go(1)}
            className="absolute right-1 top-1/2 z-30 hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur hover:bg-black/70 md:grid lg:right-6"
          >
            <Chevron dir="right" />
          </button>
        </>
      )}
    </div>
  );
}
