const WHITE = [245, 249, 255];
const ROYAL_BLUE = [20, 35, 145];
const RIPPLE_BLUE = [67, 211, 255];

export function startBinaryBackground(canvas, surface) {
  const context = canvas.getContext('2d', { alpha: true });
  const digits = [];
  const ripples = [];
  let width = 0;
  let height = 0;
  let lastTime = performance.now();
  let spawnCarry = 0;

  function resize() {
    const bounds = surface.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, bounds.width);
    height = Math.max(1, bounds.height);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    context.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function spawnDigit() {
    const edge = Math.floor(Math.random() * 4);
    const margin = 8;
    let x;
    let y;
    if (edge === 0) { x = Math.random() * width; y = -margin; }
    else if (edge === 1) { x = width + margin; y = Math.random() * height; }
    else if (edge === 2) { x = Math.random() * width; y = height + margin; }
    else { x = -margin; y = Math.random() * height; }

    const targetX = width * (0.42 + Math.random() * 0.16);
    const targetY = height * (0.40 + Math.random() * 0.20);
    const distance = Math.hypot(targetX - x, targetY - y) || 1;
    const speed = 16 + Math.random() * 28;
    digits.push({
      x, y,
      vx: ((targetX - x) / distance) * speed,
      vy: ((targetY - y) / distance) * speed,
      startDistance: distance,
      targetX, targetY,
      value: Math.random() > 0.5 ? '1' : '0',
      size: 11 + Math.random() * 13,
      alpha: 0.28 + Math.random() * 0.55,
      flipGlow: 0
    });
  }

  function mix(from, to, amount) {
    return from.map((value, index) => Math.round(value + (to[index] - value) * amount));
  }

  function draw(time) {
    const delta = Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;
    context.clearRect(0, 0, width, height);

    spawnCarry += delta * Math.max(16, (width * height) / 36000);
    while (spawnCarry >= 1 && digits.length < 260) { spawnDigit(); spawnCarry -= 1; }

    for (let index = ripples.length - 1; index >= 0; index--) {
      const ripple = ripples[index];
      ripple.radius += delta * 250;
      ripple.life -= delta;
      if (ripple.life <= 0) { ripples.splice(index, 1); continue; }
      const opacity = Math.max(0, ripple.life / ripple.duration) * 0.42;
      context.beginPath();
      context.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
      context.strokeStyle = `rgba(75, 215, 255, ${opacity})`;
      context.lineWidth = 2.5;
      context.stroke();
      context.beginPath();
      context.arc(ripple.x, ripple.y, Math.max(0, ripple.radius - 16), 0, Math.PI * 2);
      context.strokeStyle = `rgba(35, 63, 190, ${opacity * 0.7})`;
      context.lineWidth = 1;
      context.stroke();
    }

    for (let index = digits.length - 1; index >= 0; index--) {
      const digit = digits[index];
      digit.x += digit.vx * delta;
      digit.y += digit.vy * delta;
      digit.flipGlow = Math.max(0, digit.flipGlow - delta * 1.8);
      const remaining = Math.hypot(digit.targetX - digit.x, digit.targetY - digit.y);
      const progress = Math.min(1, 1 - remaining / digit.startDistance);

      for (const ripple of ripples) {
        const distance = Math.hypot(digit.x - ripple.x, digit.y - ripple.y);
        if (!ripple.touched.has(digit) && Math.abs(distance - ripple.radius) < 18) {
          ripple.touched.add(digit);
          digit.value = digit.value === '0' ? '1' : '0';
          digit.flipGlow = 1;
          const angle = Math.atan2(digit.y - ripple.y, digit.x - ripple.x);
          digit.x += Math.cos(angle) * 8;
          digit.y += Math.sin(angle) * 8;
        }
      }

      const base = mix(WHITE, ROYAL_BLUE, Math.pow(progress, 0.72));
      const color = mix(base, RIPPLE_BLUE, digit.flipGlow);
      const fade = progress > 0.76 ? Math.max(0, (1 - progress) / 0.24) : 1;
      context.font = `${digit.size}px "Courier New", monospace`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.shadowBlur = digit.flipGlow * 18;
      context.shadowColor = 'rgba(65, 211, 255, .9)';
      context.fillStyle = `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${digit.alpha * fade})`;
      context.fillText(digit.value, digit.x, digit.y);
      context.shadowBlur = 0;
      if (remaining < 8 || fade <= 0.01) digits.splice(index, 1);
    }

    requestAnimationFrame(draw);
  }

  surface.addEventListener('pointerdown', event => {
    if (event.target.closest('.card')) return;
    const bounds = surface.getBoundingClientRect();
    ripples.push({ x: event.clientX - bounds.left, y: event.clientY - bounds.top, radius: 0, life: 1.35, duration: 1.35, touched: new WeakSet() });
  });

  new ResizeObserver(resize).observe(surface);
  resize();
  for (let index = 0; index < 100; index++) spawnDigit();
  requestAnimationFrame(draw);
}
