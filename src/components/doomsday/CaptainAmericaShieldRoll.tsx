import { useEffect, useRef } from 'react';

interface ShieldSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  decay: number;
  color: string;
}

export function CaptainAmericaShieldRoll({ onComplete }: { onComplete?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animId = 0;
    let completed = false;
    const startTime = performance.now();
    const totalDuration = 2300;
    const finish = () => {
      if (completed) return;
      completed = true;
      onCompleteRef.current?.();
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const sparks: ShieldSpark[] = [];
    const trailHistory: { x: number; y: number }[] = [];

    const drawVibraniumShield = (cx: number, cy: number, r: number, angle: number) => {
      ctx.save();
      ctx.translate(cx, cy);

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, r * 1.03, r * 0.92, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.rotate(angle);

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();

      const outerRedGrad = ctx.createLinearGradient(-r, -r, r, r);
      outerRedGrad.addColorStop(0, '#ef4444');
      outerRedGrad.addColorStop(0.5, '#b91c1c');
      outerRedGrad.addColorStop(1, '#7f1d1d');
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.97, 0, Math.PI * 2);
      ctx.fillStyle = outerRedGrad;
      ctx.fill();

      const silverGrad = ctx.createLinearGradient(-r, -r, r, r);
      silverGrad.addColorStop(0, '#ffffff');
      silverGrad.addColorStop(0.45, '#cbd5e1');
      silverGrad.addColorStop(0.8, '#94a3b8');
      silverGrad.addColorStop(1, '#e2e8f0');
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = silverGrad;
      ctx.fill();

      const innerRedGrad = ctx.createLinearGradient(r, -r, -r, r);
      innerRedGrad.addColorStop(0, '#dc2626');
      innerRedGrad.addColorStop(0.55, '#991b1b');
      innerRedGrad.addColorStop(1, '#ef4444');
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.63, 0, Math.PI * 2);
      ctx.fillStyle = innerRedGrad;
      ctx.fill();

      const blueGrad = ctx.createRadialGradient(-r * 0.12, -r * 0.12, 2, 0, 0, r * 0.45);
      blueGrad.addColorStop(0, '#2563eb');
      blueGrad.addColorStop(0.65, '#1e3a8a');
      blueGrad.addColorStop(1, '#172554');
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = blueGrad;
      ctx.fill();

      [0.97, 0.8, 0.63, 0.45].forEach((ratio) => {
        ctx.beginPath();
        ctx.arc(0, 0, r * ratio, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });

      const starOuter = r * 0.43;
      const starInner = r * 0.165;
      const outerPts: { x: number; y: number }[] = [];
      const innerPts: { x: number; y: number }[] = [];

      for (let i = 0; i < 5; i++) {
        const outAngle = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const inAngle = outAngle + Math.PI / 5;
        outerPts.push({
          x: Math.cos(outAngle) * starOuter,
          y: Math.sin(outAngle) * starOuter,
        });
        innerPts.push({
          x: Math.cos(inAngle) * starInner,
          y: Math.sin(inAngle) * starInner,
        });
      }

      for (let i = 0; i < 5; i++) {
        const prevInner = innerPts[(i + 4) % 5];
        const tip = outerPts[i];
        const nextInner = innerPts[i];

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(prevInner.x, prevInner.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.closePath();
        ctx.fillStyle = '#f8fafc';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(tip.x, tip.y);
        ctx.lineTo(nextInner.x, nextInner.y);
        ctx.closePath();
        ctx.fillStyle = '#94a3b8';
        ctx.fill();
      }

      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const o = outerPts[i];
        const inn = innerPts[i];
        if (i === 0) ctx.moveTo(o.x, o.y);
        else ctx.lineTo(o.x, o.y);
        ctx.lineTo(inn.x, inn.y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();

      const domeHighlight = ctx.createRadialGradient(
        -r * 0.34,
        -r * 0.34,
        r * 0.04,
        -r * 0.2,
        -r * 0.2,
        r * 0.95,
      );
      domeHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      domeHighlight.addColorStop(0.35, 'rgba(255, 255, 255, 0.10)');
      domeHighlight.addColorStop(0.75, 'rgba(0, 0, 0, 0.08)');
      domeHighlight.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
      ctx.fillStyle = domeHighlight;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.97, -Math.PI * 0.85, -Math.PI * 0.2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.restore();
    };

    const render = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.max(0, Math.min(elapsed / totalDuration, 1));
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      ctx.clearRect(0, 0, w, h);

      const radius = Math.min(Math.max(w * 0.062, 46), 72);
      const startX = -radius * 1.6;
      const endX = w + radius * 1.6;

      const eased =
        progress < 0.5
          ? 2 * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 2) / 2;

      const currentX = startX + (endX - startX) * eased;
      const distanceRolled = currentX - startX;
      const spinAngle = distanceRolled / radius;
      const rollBounce = Math.abs(Math.sin(spinAngle * 2)) * 2.2;
      const rollY = h * 0.77 - rollBounce;

      trailHistory.push({ x: currentX, y: rollY });
      if (trailHistory.length > 14) trailHistory.shift();

      if (progress > 0.04 && progress < 0.96 && Math.random() < 0.65) {
        sparks.push({
          x: currentX - radius * 0.15,
          y: rollY + radius * 0.96,
          vx: -(2.5 + Math.random() * 5.5),
          vy: -(1.2 + Math.random() * 3.8),
          size: 1.8 + Math.random() * 2.4,
          life: 1,
          decay: 0.032 + Math.random() * 0.02,
          color: Math.random() > 0.35 ? '#fde047' : '#93c5fd',
        });
      }

      if (trailHistory.length > 2) {
        const tail = trailHistory[0];
        const wakeGrad = ctx.createLinearGradient(tail.x, rollY, currentX, rollY);
        wakeGrad.addColorStop(0, 'rgba(59, 130, 246, 0)');
        wakeGrad.addColorStop(0.5, 'rgba(239, 68, 68, 0.18)');
        wakeGrad.addColorStop(1, 'rgba(255, 255, 255, 0.32)');

        ctx.save();
        ctx.fillStyle = wakeGrad;
        ctx.beginPath();
        ctx.moveTo(tail.x, rollY - radius * 0.35);
        ctx.lineTo(currentX, rollY - radius * 0.92);
        ctx.lineTo(currentX, rollY + radius * 0.92);
        ctx.lineTo(tail.x, rollY + radius * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      drawVibraniumShield(currentX, rollY, radius, spinAngle);

      ctx.save();
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.22;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = sp.color;
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (progress < 1) {
        animId = requestAnimationFrame(render);
      } else {
        finish();
      }
    };

    animId = requestAnimationFrame(render);
    const safetyTimer = window.setTimeout(finish, totalDuration + 150);
    return () => {
      cancelAnimationFrame(animId);
      window.clearTimeout(safetyTimer);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="shield-roll-overlay"
      style={{ width: '100vw', height: '100vh' }}
      className="fixed inset-0 w-screen h-screen z-40 pointer-events-none"
    />
  );
}
