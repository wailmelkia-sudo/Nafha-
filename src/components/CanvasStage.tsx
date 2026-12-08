import React, { useEffect, useRef } from 'react';
import { Download, Shapes } from 'lucide-react';
import { CanvasCommand } from '../lang/interpreter';

interface CanvasStageProps {
  commands: CanvasCommand[];
  onLoadFlagDemo?: () => void;
}

const LOGICAL_W = 480;
const LOGICAL_H = 320;

export const CanvasStage: React.FC<CanvasStageProps> = ({
  commands,
  onLoadFlagDemo,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Default clean canvas background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    for (const cmd of commands) {
      switch (cmd.type) {
        case 'clear': {
          ctx.fillStyle = cmd.color || '#FFFFFF';
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
          break;
        }
        case 'rect': {
          if (cmd.stroke) {
            ctx.strokeStyle = cmd.color;
            ctx.lineWidth = 2;
            ctx.strokeRect(cmd.x, cmd.y, cmd.w, cmd.h);
          } else {
            ctx.fillStyle = cmd.color;
            ctx.fillRect(cmd.x, cmd.y, cmd.w, cmd.h);
          }
          break;
        }
        case 'circle': {
          ctx.beginPath();
          ctx.arc(cmd.x, cmd.y, Math.max(0, cmd.r), 0, Math.PI * 2);
          if (cmd.stroke) {
            ctx.strokeStyle = cmd.color;
            ctx.lineWidth = 2;
            ctx.stroke();
          } else {
            ctx.fillStyle = cmd.color;
            ctx.fill();
          }
          break;
        }
        case 'line': {
          ctx.beginPath();
          ctx.moveTo(cmd.x1, cmd.y1);
          ctx.lineTo(cmd.x2, cmd.y2);
          ctx.strokeStyle = cmd.color;
          ctx.lineWidth = cmd.width;
          ctx.lineCap = 'round';
          ctx.stroke();
          break;
        }
        case 'star': {
          const points = Math.max(3, Math.floor(cmd.points));
          const outerR = Math.max(1, cmd.r);
          const innerR = outerR * 0.382;
          ctx.beginPath();
          for (let i = 0; i < points * 2; i++) {
            const angle = (i * Math.PI) / points - Math.PI / 2;
            const radius = i % 2 === 0 ? outerR : innerR;
            const px = cmd.x + Math.cos(angle) * radius;
            const py = cmd.y + Math.sin(angle) * radius;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = cmd.color;
          ctx.fill();
          break;
        }
        case 'crescent': {
          // True geometric crescent with transparent interior (works over split green/white backgrounds!)
          const R = Math.max(4, cmd.r);
          const r = R * 0.8;
          const offsetX = R * 0.27;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cmd.x, cmd.y, R, 0, Math.PI * 2, false);
          ctx.arc(cmd.x + offsetX, cmd.y, r, 0, Math.PI * 2, true);
          ctx.fillStyle = cmd.color;
          ctx.fill('evenodd');
          ctx.restore();
          break;
        }
        case 'text': {
          ctx.fillStyle = cmd.color;
          ctx.font = `600 ${cmd.size}px "IBM Plex Sans Arabic", sans-serif`;
          ctx.textBaseline = 'middle';
          ctx.fillText(cmd.text, cmd.x, cmd.y);
          break;
        }
      }
    }

    ctx.restore();
  }, [commands]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nafha-canvas.png';
    a.click();
  };

  if (commands.length === 0) {
    return (
      <div className="flex h-full min-h-[320px] flex-col items-center justify-center p-8 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-emerald-700 dark:text-emerald-400">
          <Shapes className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          اللوحة الرسومية جاهزة
        </h3>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          استعمل أوامر الرسم مثل <code className="font-mono text-emerald-700 dark:text-emerald-400">ارسم_مستطيل</code> و <code className="font-mono text-emerald-700 dark:text-emerald-400">ارسم_هلال</code> و <code className="font-mono text-emerald-700 dark:text-emerald-400">ارسم_نجمة</code> لرسم أشكال تفاعلية هنا.
        </p>
        {onLoadFlagDemo && (
          <button
            type="button"
            onClick={onLoadFlagDemo}
            className="mt-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-600 dark:hover:border-emerald-500 transition-colors whitespace-nowrap"
          >
            جرب رسم العلم الجزائري
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="tabular-nums">الأبعاد: 480 × 320 بكسل · {commands.length} أمر رسم</span>
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>حفظ كصورة</span>
        </button>
      </div>
      <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white shadow-xs">
        <canvas
          ref={canvasRef}
          className="block w-full h-auto aspect-[3/2]"
        />
      </div>
    </div>
  );
};
