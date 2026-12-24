import { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, RotateCcw, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface AccidentSketchPadProps {
  value: string;
  onChange: (dataUrl: string) => void;
}

type PenColor = '#0f172a' | '#065f46' | '#dc2626';

export function AccidentSketchPad({ value, onChange }: AccidentSketchPadProps) {
  const { t } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isOpen, setIsOpen] = useState(Boolean(value));
  const [isDrawing, setIsDrawing] = useState(false);
  const [penColor, setPenColor] = useState<PenColor>('#0f172a');
  const [history, setHistory] = useState<string[]>([]);

  const drawRoadTemplate = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    kind: 'intersection' | 'straight'
  ) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);

    if (kind === 'intersection') {
      // Crossroad lines
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, height / 2 - 48, width, 96);
      ctx.fillRect(width / 2 - 48, 0, 96, height);

      ctx.beginPath();
      ctx.moveTo(0, height / 2 - 48);
      ctx.lineTo(width / 2 - 48, height / 2 - 48);
      ctx.lineTo(width / 2 - 48, 0);
      ctx.moveTo(width / 2 + 48, 0);
      ctx.lineTo(width / 2 + 48, height / 2 - 48);
      ctx.lineTo(width, height / 2 - 48);
      ctx.moveTo(0, height / 2 + 48);
      ctx.lineTo(width / 2 - 48, height / 2 + 48);
      ctx.lineTo(width / 2 - 48, height);
      ctx.moveTo(width / 2 + 48, height);
      ctx.lineTo(width / 2 + 48, height / 2 + 48);
      ctx.lineTo(width, height / 2 + 48);
      ctx.stroke();

      // Center dashed lanes
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width / 2 - 52, height / 2);
      ctx.moveTo(width / 2 + 52, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.moveTo(width / 2, 0);
      ctx.lineTo(width / 2, height / 2 - 52);
      ctx.moveTo(width / 2, height / 2 + 52);
      ctx.lineTo(width / 2, height);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, height / 2 - 58, width, 116);
      ctx.beginPath();
      ctx.moveTo(0, height / 2 - 58);
      ctx.lineTo(width, height / 2 - 58);
      ctx.moveTo(0, height / 2 + 58);
      ctx.lineTo(width, height / 2 + 58);
      ctx.stroke();

      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Subtle North indicator
    ctx.fillStyle = '#64748b';
    ctx.font = '600 11px monospace';
    ctx.fillText('N ↑', width - 34, 22);
  };

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (value) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = value;
    } else {
      drawRoadTemplate(ctx, canvas.width, canvas.height, 'intersection');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const snap = canvas.toDataURL('image/png');
    setHistory((prev) => [...prev.slice(-14), snap]);
  };

  const getPointerPos = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    pushSnapshot();
    const { x, y } = getPointerPos(e);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    canvas.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange(canvas.toDataURL('image/png'));
  };

  const applyTemplate = (kind: 'intersection' | 'straight') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    pushSnapshot();
    drawRoadTemplate(ctx, canvas.width, canvas.height, kind);
    onChange(canvas.toDataURL('image/png'));
  };

  const stampVehicle = (label: 'A (Insured)' | 'B (3rd Party)', color: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    pushSnapshot();

    const cx = label.startsWith('A') ? canvas.width * 0.36 : canvas.width * 0.62;
    const cy = canvas.height * 0.5;

    ctx.fillStyle = color;
    ctx.fillRect(cx - 24, cy - 13, 48, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(label.startsWith('A') ? 'CAR A' : 'CAR B', cx - 18, cy + 4);
    onChange(canvas.toDataURL('image/png'));
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || history.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      onChange(canvas.toDataURL('image/png'));
    };
    img.src = previous;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    pushSnapshot();
    drawRoadTemplate(ctx, canvas.width, canvas.height, 'intersection');
    onChange('');
  };

  const handleSkipSketch = () => {
    setHistory([]);
    onChange('');
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {t.sketch.title}{' '}
              <span className="font-normal text-slate-500">{t.sketch.optional}</span>
            </p>
            <p className="text-xs text-slate-500">
              {t.sketch.collapsedDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <PenTool className="h-3.5 w-3.5 text-[#0d1b2a]" />
            {t.sketch.openBtn}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            {t.sketch.title}{' '}
            <span className="font-normal text-slate-500">{t.sketch.optional}</span>
          </p>
          <p className="text-xs text-slate-500">
            {t.sketch.openDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyTemplate('intersection')}
            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {t.sketch.fourWay}
          </button>
          <button
            type="button"
            onClick={() => applyTemplate('straight')}
            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {t.sketch.twoWay}
          </button>
          <button
            type="button"
            onClick={() => stampVehicle('A (Insured)', '#065f46')}
            className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0"
          >
            {t.sketch.placeCarA}
          </button>
          <button
            type="button"
            onClick={() => stampVehicle('B (3rd Party)', '#dc2626')}
            className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100 whitespace-nowrap shrink-0"
          >
            {t.sketch.placeCarB}
          </button>
          <button
            type="button"
            onClick={handleSkipSketch}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <X className="h-3.5 w-3.5 text-[#0d1b2a]" />
            {t.sketch.skipSketch}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>{t.sketch.penLabel}</span>
          <button
            type="button"
            aria-label={t.sketch.ink}
            onClick={() => setPenColor('#0f172a')}
            className={`rounded-md border px-2.5 py-1 font-medium whitespace-nowrap shrink-0 ${
              penColor === '#0f172a'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 text-slate-700'
            }`}
          >
            {t.sketch.ink}
          </button>
          <button
            type="button"
            aria-label={t.sketch.insuredPath}
            onClick={() => setPenColor('#065f46')}
            className={`rounded-md border px-2.5 py-1 font-medium whitespace-nowrap shrink-0 ${
              penColor === '#065f46'
                ? 'border-emerald-800 bg-emerald-800 text-white'
                : 'border-slate-200 text-emerald-800'
            }`}
          >
            {t.sketch.insuredPath}
          </button>
          <button
            type="button"
            aria-label={t.sketch.impactThirdParty}
            onClick={() => setPenColor('#dc2626')}
            className={`rounded-md border px-2.5 py-1 font-medium whitespace-nowrap shrink-0 ${
              penColor === '#dc2626'
                ? 'border-rose-700 bg-rose-700 text-white'
                : 'border-slate-200 text-rose-700'
            }`}
          >
            {t.sketch.impactThirdParty}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#0d1b2a]" />
            {t.sketch.undo}
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Eraser className="h-3.5 w-3.5 text-[#0d1b2a]" />
            {t.sketch.reset}
          </button>
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-lg border border-slate-300 bg-white">
        <canvas
          ref={canvasRef}
          width={680}
          height={260}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="h-56 w-full cursor-crosshair touch-none bg-white sm:h-64"
        />
      </div>
    </div>
  );
}
