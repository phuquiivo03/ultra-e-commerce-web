"use client";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

export type HeroSlide = { id: string; label: string; content: ReactNode };
export function HomepageHeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [active, setActive] = useState(0),
    [paused, setPaused] = useState(false),
    [hovered, setHovered] = useState(false),
    [focused, setFocused] = useState(false),
    [hidden, setHidden] = useState(false),
    [reduced, setReduced] = useState(true),
    [dragging, setDragging] = useState(false);
  const pointer = useRef<{
    id: number;
    x: number;
    y: number;
    dragging: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const move = (delta: number) =>
    setActive((index) => (index + delta + slides.length) % slides.length);

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId) return;
    pointer.current = null;
    if (!start.dragging) return;
    const dx = event.clientX - start.x;
    if (event.type === "pointerup" && Math.abs(dx) > 50) {
      const next = active + (dx > 0 ? -1 : 1);
      if (next >= 0 && next < slides.length) setActive(next);
    }
    event.currentTarget.style.removeProperty("--hero-drag-offset");
    setDragging(false);
  }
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
    if (
      paused ||
      hovered ||
      focused ||
      hidden ||
      reduced ||
      dragging ||
      slides.length < 2
    )
      return;
    const timer = setTimeout(
      () => setActive((active + 1) % slides.length),
      7500,
    );
    return () => clearTimeout(timer);
  }, [
    active,
    paused,
    hovered,
    focused,
    hidden,
    reduced,
    dragging,
    slides.length,
  ]);
  return (
    <div
      className="home-hero-carousel"
      role="region"
      aria-roledescription="băng chuyền"
      aria-label="Khám phá dịch vụ VOLT Store"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setHovered(false);
      }}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(e) => {
        if (slides.length < 2) return;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      <div
        className={`home-hero-track${dragging ? " is-dragging" : ""}`}
        style={{
          transform: `translateX(calc(${-active * 100}% + var(--hero-drag-offset, 0px)))`,
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || slides.length < 2) return;
          suppressClick.current = false;
          pointer.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            dragging: false,
          };
        }}
        onPointerMove={(e) => {
          const start = pointer.current;
          if (!start || start.id !== e.pointerId) return;
          const dx = e.clientX - start.x;
          if (!start.dragging) {
            if (
              Math.abs(dx) < 8 ||
              Math.abs(dx) <= Math.abs(e.clientY - start.y) * 1.5
            )
              return;
            e.currentTarget.setPointerCapture(e.pointerId);
            start.dragging = true;
            suppressClick.current = true;
            setDragging(true);
          }
          const atEdge = dx > 0 ? active === 0 : active === slides.length - 1;
          const width = e.currentTarget.offsetWidth;
          const offset = Math.max(-width, Math.min(dx, width));
          e.currentTarget.style.setProperty(
            "--hero-drag-offset",
            `${atEdge ? offset / 4 : offset}px`,
          );
        }}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={(e) => {
          if (e.target === e.currentTarget) finishDrag(e);
        }}
        onPointerLeave={(e) => {
          if (!pointer.current?.dragging) finishDrag(e);
        }}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (suppressClick.current && e.detail !== 0) {
            e.preventDefault();
            e.stopPropagation();
          }
          suppressClick.current = false;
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
      </div>
      {slides.length > 1 && (
        <div className="home-hero-controls">
          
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
          
        </div>
      )}
      <span
        className="visually-hidden"
        aria-live={paused || focused || reduced ? "polite" : "off"}
      >
        {slides[active]?.label}
      </span>
    </div>
  );
}
