"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Item = { thumb: string; large: string; width: number | null; height: number | null; description: string };

const ZOOM = 2.5;
const DRAG_THRESHOLD = 6; // px of movement before a press counts as dragging, not clicking
const SWIPE_DISTANCE = 50;

/** Pictures in their own proportions with museum-style labels, and a full-screen viewer. */
export function GalleryGrid({ images, zoomHint }: { images: Item[]; zoomHint: string }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <>
      <div className="image-grid">
        {images.map((img, i) => (
          <figure key={img.large} className="gallery-item">
            <button className="thumb" onClick={() => setOpenIndex(i)}>
              <img
                src={img.thumb}
                alt={img.description}
                loading="lazy"
                width={img.width ?? undefined}
                height={img.height ?? undefined}
              />
            </button>
            {img.description && (
              <figcaption className="museum-label">
                <span className="label-number">{i + 1}.</span> {img.description}
              </figcaption>
            )}
          </figure>
        ))}
      </div>

      {openIndex !== null && (
        <Lightbox
          images={images}
          index={openIndex}
          onIndex={setOpenIndex}
          onClose={() => setOpenIndex(null)}
          zoomHint={zoomHint}
        />
      )}
    </>
  );
}

function Lightbox({
  images,
  index,
  onIndex,
  onClose,
  zoomHint,
}: {
  images: Item[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  zoomHint: string;
}) {
  const current = images[index];
  // zoom: null = whole picture; otherwise the point zoomed into (in % of the picture) and how far it was dragged
  const [zoom, setZoom] = useState<{ originX: number; originY: number; panX: number; panY: number } | null>(null);
  const press = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean } | null>(null);
  const strip = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (i: number) => {
      setZoom(null);
      onIndex((i + images.length) % images.length);
    },
    [images.length, onIndex],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [index, go, onClose]);

  // keep the current picture visible in the strip at the bottom
  useEffect(() => {
    strip.current?.querySelector(".active")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [index]);

  function onPointerDown(e: React.PointerEvent<HTMLImageElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, y: e.clientY, panX: zoom?.panX ?? 0, panY: zoom?.panY ?? 0, moved: false };
  }

  function onPointerMove(e: React.PointerEvent<HTMLImageElement>) {
    const p = press.current;
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD) p.moved = true;
    if (zoom && p.moved) setZoom({ ...zoom, panX: p.panX + dx / ZOOM, panY: p.panY + dy / ZOOM });
  }

  function onPointerUp(e: React.PointerEvent<HTMLImageElement>) {
    const p = press.current;
    press.current = null;
    if (!p) return;
    const dx = e.clientX - p.x;
    if (!p.moved) {
      // a click: zoom into the clicked point, or back out
      if (zoom) return setZoom(null);
      const rect = e.currentTarget.getBoundingClientRect();
      setZoom({
        originX: ((e.clientX - rect.left) / rect.width) * 100,
        originY: ((e.clientY - rect.top) / rect.height) * 100,
        panX: 0,
        panY: 0,
      });
    } else if (!zoom && Math.abs(dx) > SWIPE_DISTANCE) {
      go(index + (dx < 0 ? 1 : -1)); // swipe to the next / previous picture
    }
  }

  return (
    <div className="lightbox" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <button className="lb-close" onClick={onClose} aria-label="Zatvori">
        ✕
      </button>
      {images.length > 1 && (
        <>
          <button className="lb-arrow left" onClick={() => go(index - 1)} aria-label="Prethodna">
            ‹
          </button>
          <button className="lb-arrow right" onClick={() => go(index + 1)} aria-label="Sljedeća">
            ›
          </button>
        </>
      )}

      <div className={`lb-stage ${zoom ? "zoomed" : ""}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
        <img
          key={current.large}
          src={current.large}
          alt={current.description}
          draggable={false}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (press.current = null)}
          style={
            zoom
              ? {
                  transformOrigin: `${zoom.originX}% ${zoom.originY}%`,
                  transform: `scale(${ZOOM}) translate(${zoom.panX}px, ${zoom.panY}px)`,
                }
              : undefined
          }
        />
      </div>

      <div className="lb-info">
        {current.description && <p className="lb-caption">{current.description}</p>}
        <p className="lb-counter">
          {index + 1} / {images.length}
          <span className="lb-hint"> · {zoomHint}</span>
        </p>
      </div>

      {images.length > 1 && (
        <div className="lb-strip" ref={strip}>
          {images.map((img, i) => (
            <button key={img.large} className={i === index ? "active" : ""} onClick={() => go(i)} aria-label={`${i + 1}`}>
              <img src={img.thumb} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
