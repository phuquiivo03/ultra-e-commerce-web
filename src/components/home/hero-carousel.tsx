"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

export type HeroSlide = { id: string; label: string; content: ReactNode };
export function HomepageHeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [active, setActive] = useState(0),
    [paused, setPaused] = useState(false),
    [hovered, setHovered] = useState(false),
    [focused, setFocused] = useState(false),
    [hidden, setHidden] = useState(false),
    [reduced, setReduced] = useState(true);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const move = (delta: number) =>
    setActive((index) => (index + delta + slides.length) % slides.length);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const preference = () => setReduced(media.matches),
      visibility = () => setHidden(document.hidden);
    preference();
    visibility();
    media.addEventListener("change", preference);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      media.removeEventListener("change", preference);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  useEffect(() => {
    if (paused || hovered || focused || hidden || reduced || slides.length < 2)
      return;
    const timer = setInterval(
      () => setActive((index) => (index + 1) % slides.length),
      7500,
    );
    return () => clearInterval(timer);
  }, [paused, hovered, focused, hidden, reduced, slides.length]);
  return (
    <div
      className="home-hero-carousel"
      role="region"
      aria-roledescription="băng chuyền"
      aria-label="Khám phá dịch vụ VOLT Store"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        }
      }}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        if (touch.current) {
          const dx = e.changedTouches[0].clientX - touch.current.x,
            dy = e.changedTouches[0].clientY - touch.current.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
            move(dx > 0 ? -1 : 1);
        }
        touch.current = null;
      }}
    >
      {slides.map((slide, index) => (
        <div
          key={slide.id}
          className={`home-hero-slide${index === active ? " is-active" : ""}`}
          role="group"
          aria-roledescription="trang chiếu"
          aria-label={`${index + 1} / ${slides.length}: ${slide.label}`}
          aria-hidden={index !== active}
          inert={index !== active}
        >
          {slide.content}
        </div>
      ))}
      {/* <div className="home-hero-controls">
        <button
          type="button"
          aria-label="Trang chiếu trước"
          onClick={() => move(-1)}
        >
          <ChevronLeft size={16} />
        </button>
        <div className="home-hero-dots">
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              aria-label={`Xem trang chiếu ${index + 1}: ${slide.label}`}
              aria-current={active === index ? "true" : undefined}
              onClick={() => setActive(index)}
            >
              <span />
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Trang chiếu tiếp theo"
          onClick={() => move(1)}
        >
          <ChevronRight size={16} />
        </button>
        <button
          type="button"
          aria-label={
            paused || reduced ? "Phát trình chiếu" : "Tạm dừng trình chiếu"
          }
          aria-pressed={paused}
          onClick={() => {
            setPaused((p) => !p);
          }}
          disabled={reduced}
          title={
            reduced
              ? "Tự động chuyển đã tắt theo tùy chọn giảm chuyển động"
              : undefined
          }
        >
          {paused || reduced ? <Play size={14} /> : <Pause size={14} />}
        </button>
      </div> */}
      <span
        className="visually-hidden"
        aria-live={paused || focused || reduced ? "polite" : "off"}
      >
        {slides[active].label}
      </span>
    </div>
  );
}
