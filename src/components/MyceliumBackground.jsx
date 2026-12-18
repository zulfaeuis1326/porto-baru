import { useEffect, useRef } from "react";

// Latar berupa jaringan miselium: simpul mengalir pelan melintasi layar, benang tumbuh ke arah kursor,
// dan klik mengirim denyut sinyal yang merambat dari simpul ke simpul.
const LINE = "71, 105, 170";
const SIGNAL = "37, 99, 235";
const LINK_DISTANCE = 150;
const REACH_RADIUS = 210;
const PULSE_SPEED = 0.42; // piksel per milidetik
const PULSE_DEPTH = 5;
const AUTO_PULSE_MS = 2600; // sinyal otomatis supaya latar tetap hidup tanpa interaksi
const MARGIN = 40;

function seeded(index, salt) {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function MyceliumBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return undefined;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let nodes = [];
    let frameId = 0;
    let pulses = [];
    const pointer = { x: -9999, y: -9999, active: false };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      const count = Math.min(90, Math.max(28, Math.round((width * height) / 21000)));
      nodes = Array.from({ length: count }, (_value, index) => ({
        anchorX: seeded(index, 1) * width,
        anchorY: seeded(index, 2) * height,
        amplitude: 10 + seeded(index, 3) * 22,
        speed: 0.00035 + seeded(index, 4) * 0.0004,
        // Arus pelan ke kanan-atas; tiap simpul sedikit beda arah dan kecepatan.
        vx: (0.008 + seeded(index, 7) * 0.014),
        vy: -(0.002 + seeded(index, 8) * 0.008),
        phase: seeded(index, 5) * Math.PI * 2,
        size: 1.2 + seeded(index, 6) * 1.8,
        x: 0,
        y: 0,
        reach: 0,
        glow: 0
      }));
      pulses = [];
    };

    let lastTime = 0;
    let nextAutoPulse = AUTO_PULSE_MS;
    // Gerak diperlambat (bukan dihentikan) bila pengguna meminta animasi dikurangi.
    const tempo = reducedMotion ? 0.35 : 1;

    const place = (time) => {
      const delta = Math.min(64, time - lastTime) * tempo;
      lastTime = time;
      nodes.forEach((node) => {
        node.anchorX += node.vx * delta;
        node.anchorY += node.vy * delta;
        if (node.anchorX > width + MARGIN) node.anchorX = -MARGIN;
        if (node.anchorY < -MARGIN) node.anchorY = height + MARGIN;
        const drift = time * node.speed * tempo;
        let x = node.anchorX + Math.sin(drift + node.phase) * node.amplitude;
        let y = node.anchorY + Math.cos(drift * 0.8 + node.phase) * node.amplitude * 0.7;
        const distance = Math.hypot(pointer.x - x, pointer.y - y);
        const near = pointer.active && distance < REACH_RADIUS;
        node.reach += ((near ? 1 : 0) - node.reach) * 0.06;
        if (node.reach > 0.01) {
          // Simpul condong sedikit ke arah kursor, seperti hifa mencari nutrisi.
          const pull = node.reach * 0.12;
          x += (pointer.x - x) * pull;
          y += (pointer.y - y) * pull;
        }
        node.x = x;
        node.y = y;
        node.glow *= 0.94;
      });
    };

    // Kurva lengkung yang tetap untuk setiap pasangan supaya benang terlihat organik.
    const curve = (a, b, indexA, indexB) => {
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const bend = (seeded(indexA * 7 + indexB, 9) - 0.5) * 0.5;
      return { cx: midX - (b.y - a.y) * bend, cy: midY + (b.x - a.x) * bend };
    };

    const pointOnCurve = (a, b, control, t) => {
      const inverse = 1 - t;
      return {
        x: inverse * inverse * a.x + 2 * inverse * t * control.cx + t * t * b.x,
        y: inverse * inverse * a.y + 2 * inverse * t * control.cy + t * t * b.y
      };
    };

    const neighbours = (index) => {
      const origin = nodes[index];
      const result = [];
      nodes.forEach((node, other) => {
        if (other !== index && Math.hypot(node.x - origin.x, node.y - origin.y) < LINK_DISTANCE) result.push(other);
      });
      return result;
    };

    const draw = (time) => {
      place(time);
      context.clearRect(0, 0, width, height);
      context.lineCap = "round";

      for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
          const a = nodes[i];
          const b = nodes[j];
          const distance = Math.hypot(a.x - b.x, a.y - b.y);
          if (distance > LINK_DISTANCE) continue;
          const strength = 1 - distance / LINK_DISTANCE;
          const energy = Math.max(a.reach, b.reach, a.glow, b.glow);
          const control = curve(a, b, i, j);
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.quadraticCurveTo(control.cx, control.cy, b.x, b.y);
          context.strokeStyle = `rgba(${LINE}, ${0.14 + strength * 0.24 + energy * 0.3})`;
          context.lineWidth = 0.7 + strength * 0.8 + energy * 0.8;
          context.stroke();
        }
      }

      // Benang yang tumbuh dari simpul terdekat menuju kursor.
      nodes.forEach((node, index) => {
        if (node.reach < 0.02) return;
        const end = { x: node.x + (pointer.x - node.x) * node.reach, y: node.y + (pointer.y - node.y) * node.reach };
        const control = curve(node, pointer, index, 3);
        context.beginPath();
        context.moveTo(node.x, node.y);
        context.quadraticCurveTo(
          node.x + (control.cx - node.x) * node.reach,
          node.y + (control.cy - node.y) * node.reach,
          end.x,
          end.y
        );
        context.strokeStyle = `rgba(${SIGNAL}, ${node.reach * 0.55})`;
        context.lineWidth = 1.2;
        context.stroke();
      });

      nodes.forEach((node) => {
        context.beginPath();
        context.arc(node.x, node.y, node.size + node.reach * 1.2 + node.glow * 3, 0, Math.PI * 2);
        context.fillStyle = node.glow > 0.05
          ? `rgba(${SIGNAL}, ${0.35 + node.glow * 0.55})`
          : `rgba(${LINE}, ${0.45 + node.reach * 0.45})`;
        context.fill();
      });

      const spawned = [];
      pulses = pulses.filter((pulse) => {
        const from = nodes[pulse.from];
        const to = nodes[pulse.to];
        if (!from || !to) return false;
        const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
        const progress = (time - pulse.start) * PULSE_SPEED / length;
        if (progress >= 1) {
          to.glow = 1;
          if (pulse.depth < PULSE_DEPTH) {
            neighbours(pulse.to)
              .filter((next) => !pulse.visited.has(next))
              .slice(0, 3)
              .forEach((next) => {
                pulse.visited.add(next);
                spawned.push({ from: pulse.to, to: next, start: time, depth: pulse.depth + 1, visited: pulse.visited });
              });
          }
          return false;
        }
        const control = curve(from, to, Math.min(pulse.from, pulse.to), Math.max(pulse.from, pulse.to));
        const point = pointOnCurve(from, to, control, progress);
        context.beginPath();
        context.arc(point.x, point.y, 3.4, 0, Math.PI * 2);
        context.fillStyle = `rgba(${SIGNAL}, 0.9)`;
        context.fill();
        return true;
      });
      pulses.push(...spawned);

      if (!reducedMotion && time > nextAutoPulse && document.visibilityState === "visible") {
        nextAutoPulse = time + AUTO_PULSE_MS;
        sendPulse(Math.floor(Math.random() * nodes.length), time);
      }
      frameId = window.requestAnimationFrame(draw);
    };

    const sendPulse = (origin, now) => {
      if (!nodes[origin]) return;
      nodes[origin].glow = 1;
      const visited = new Set([origin]);
      neighbours(origin).forEach((next) => {
        visited.add(next);
        pulses.push({ from: origin, to: next, start: now, depth: 1, visited });
      });
    };

    const onPointerMove = (event) => {
      if (event.pointerType === "touch") return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
    };
    const onPointerLeave = () => { pointer.active = false; };
    const onPointerDown = (event) => {
      if (reducedMotion || event.target.closest?.("a, button, input, textarea, select, label")) return;
      let nearest = -1;
      let best = Infinity;
      nodes.forEach((node, index) => {
        const distance = Math.hypot(node.x - event.clientX, node.y - event.clientY);
        if (distance < best) { best = distance; nearest = index; }
      });
      if (nearest >= 0) sendPulse(nearest, performance.now());
    };
    const onResize = () => resize();

    resize();
    frameId = window.requestAnimationFrame(draw);
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("pointerdown", onPointerDown);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  return <canvas className="mycelium-background" ref={canvasRef} aria-hidden="true" />;
}

export default MyceliumBackground;
