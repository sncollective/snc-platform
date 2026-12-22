import { Aperture, ChevronLeft, ChevronRight } from "lucide-react";
import type React from "react";
import type { KeyboardEvent } from "react";
import { useId, useState } from "react";

import type { StudioPhotoSlide } from "./studio-page-content.js";
import { STUDIO_CAROUSEL_LABEL } from "./studio-page-content.js";
import styles from "./studio-photo-carousel.module.css";

// ── Private Constants ──

/** Intrinsic size every slide frame reserves; photos are cropped to this box. */
const SLIDE_WIDTH = 1200;
const SLIDE_HEIGHT = 675;

// ── Public Types ──

export interface StudioPhotoCarouselProps {
  readonly slides: readonly StudioPhotoSlide[];
}

// ── Public API ──

/**
 * Studio photo carousel. A labelled `carousel` region with Previous / Next buttons, a
 * `1 / N` counter, pill indicators and Left / Right arrow navigation while focus is inside.
 * Every slide stays mounted; only the active slide is exposed to assistive technology, so
 * non-active images can load lazily. Slides without a `src` render an editorial placeholder.
 */
export function StudioPhotoCarousel({
  slides,
}: StudioPhotoCarouselProps): React.ReactElement {
  const [activeIndex, setActiveIndex] = useState(0);
  const trackId = useId();
  const count = slides.length;
  const active = slides[activeIndex];

  if (count === 0 || active === undefined) {
    return (
      <section
        className={styles.carousel}
        aria-roledescription="carousel"
        aria-label={STUDIO_CAROUSEL_LABEL}
      />
    );
  }

  const goTo = (index: number): void => {
    setActiveIndex((index + count) % count);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        goTo(activeIndex - 1);
        break;
      case "ArrowRight":
        event.preventDefault();
        goTo(activeIndex + 1);
        break;
      default:
        break;
    }
  };

  return (
    <section
      className={styles.carousel}
      aria-roledescription="carousel"
      aria-label={STUDIO_CAROUSEL_LABEL}
      onKeyDown={handleKeyDown}
    >
      <figure className={styles.figure}>
        <div className={styles.frame}>
          <div
            id={trackId}
            className={styles.track}
            style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          >
            {slides.map((slide, index) => {
              const isActive = index === activeIndex;
              return (
                <div
                  key={slide.id}
                  className={styles.slide}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${index + 1} of ${count}`}
                  aria-hidden={!isActive}
                  inert={!isActive}
                >
                  {slide.src !== null ? (
                    <img
                      className={styles.image}
                      src={slide.src}
                      alt={slide.alt}
                      width={SLIDE_WIDTH}
                      height={SLIDE_HEIGHT}
                      loading={isActive ? "eager" : "lazy"}
                      decoding="async"
                    />
                  ) : (
                    <div className={styles.placeholder}>
                      <div className={styles.placeholderMotif} aria-hidden="true" />
                      <Aperture
                        className={styles.placeholderIcon}
                        size={28}
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <p className={styles.placeholderTitle}>{slide.title}</p>
                      <span className={styles.placeholderBadge}>Photo coming soon</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <figcaption className={styles.caption} aria-live="polite">
          {active.caption}
        </figcaption>
      </figure>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.arrow}
          onClick={() => goTo(activeIndex - 1)}
          aria-label="Previous slide"
          aria-controls={trackId}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.arrow}
          onClick={() => goTo(activeIndex + 1)}
          aria-label="Next slide"
          aria-controls={trackId}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>
        <div className={styles.dots} role="group" aria-label="Choose a slide">
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              className={styles.dot}
              onClick={() => goTo(index)}
              aria-label={`Go to slide ${index + 1}: ${slide.title}`}
              aria-current={index === activeIndex ? "true" : undefined}
            />
          ))}
        </div>
        <p className={styles.counter}>
          {activeIndex + 1} / {count}
        </p>
      </div>
    </section>
  );
}
