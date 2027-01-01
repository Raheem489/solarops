"use client";

import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";

type Point = [x: number, y: number];
type Stroke = Point[];

const EXPORT_WIDTH = 800;
const HEIGHT_RATIO = 0.4;
/** Shorter marks, as a fraction of the pad width, are treated as accidental taps. */
const MIN_INK = 0.15;

/** Points are stored as fractions of the pad width, so rotating the phone keeps the signature. */
export function SignaturePad({
  label,
  onChange,
}: {
  label: string;
  onChange: (dataUrl: string | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const drawing = useRef(false);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      element.width = element.clientWidth * window.devicePixelRatio;
      element.height = element.width * HEIGHT_RATIO;
      draw(element, strokes.current);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function addPoint(event: React.PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    strokes.current
      .at(-1)
      ?.push([(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.width]);
    draw(event.currentTarget, strokes.current);
  }

  function finishStroke() {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(inkLength(strokes.current) >= MIN_INK ? toPng(strokes.current) : null);
  }

  function clear() {
    strokes.current = [];
    if (canvas.current) draw(canvas.current, []);
    onChange(null);
  }

  return (
    <div>
      <p id="signature-label" className="mb-2 font-semibold">
        {label}
      </p>
      <canvas
        ref={canvas}
        role="img"
        aria-labelledby="signature-label"
        className="aspect-[5/2] w-full touch-none rounded-md border border-input bg-white"
        onPointerDown={(event) => {
          if (drawing.current || event.button !== 0) return; // ignore a resting palm
          event.currentTarget.setPointerCapture(event.pointerId);
          drawing.current = true;
          strokes.current.push([]);
          addPoint(event);
        }}
        onPointerMove={(event) => {
          if (drawing.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
            addPoint(event);
          }
        }}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
      />
      <Button type="button" variant="ghost" onClick={clear}>
        Clear signature
      </Button>
    </div>
  );
}

function draw(canvas: HTMLCanvasElement, strokes: Stroke[]) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width } = canvas;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, canvas.height);
  context.strokeStyle = "#0a0a0a";
  context.lineWidth = width / 160;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const stroke of strokes) {
    context.beginPath();
    stroke.forEach(([x, y], index) => {
      if (index === 0) context.moveTo(x * width, y * width);
      context.lineTo(x * width, y * width);
    });
    context.stroke();
  }
}

function toPng(strokes: Stroke[]): string {
  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_WIDTH;
  canvas.height = EXPORT_WIDTH * HEIGHT_RATIO;
  draw(canvas, strokes);
  return canvas.toDataURL("image/png");
}

function inkLength(strokes: Stroke[]): number {
  let total = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i++) {
      total += Math.hypot(stroke[i][0] - stroke[i - 1][0], stroke[i][1] - stroke[i - 1][1]);
    }
  }
  return total;
}
