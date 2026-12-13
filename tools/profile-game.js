// Paste into the Web Inspector console during play. Move normally for 15 seconds.
// Read-only. Does not change the camera, resolution, save, animation loop or GL state.
void (async () => {
  const game = window.__game;
  if (!game?.session.begun) throw new Error("Enter a level before starting the sample.");
  const { renderer, dynres, session } = game;
  const canvas = renderer.domElement;
  const frames = [];
  const next = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const start = await next();
  let previous = start;
  let changes = 0;
  const snapshot = () => {
    const { calls, triangles } = renderer.info.render;
    return { level: dynres.level, calls, triangles };
  };
  let lastFrame = snapshot();
  while (previous - start < 15_000) {
    const now = await next();
    if (document.hidden || now - previous > 1000 || game.session !== session) {
      console.warn("Interrupted sample. Stay in one visible level and try again.");
      return;
    }
    // Each interval follows the frame drawn at its start.
    frames.push({ ms: now - previous, ...lastFrame });
    previous = now;
    const frame = snapshot();
    if (frame.level !== lastFrame.level) changes++;
    lastFrame = frame;
  }

  const summarize = (label, rows) => {
    const durations = rows.map((r) => r.ms).sort((a, b) => a - b);
    const total = durations.reduce((a, b) => a + b, 0);
    const quantile = (fraction) => +durations[Math.ceil(durations.length * fraction) - 1].toFixed(2);
    const mean = (key) => Math.round(rows.reduce((sum, r) => sum + r[key], 0) / rows.length);
    return {
      quality: label,
      frames: rows.length,
      seconds: +(total / 1000).toFixed(2),
      fps: +((rows.length * 1000) / total).toFixed(1),
      p50ms: quantile(0.5),
      p95ms: quantile(0.95),
      p99ms: quantile(0.99),
      over24ms: durations.filter((n) => n > 24).length,
      over48ms: durations.filter((n) => n > 48).length,
      meanCalls: mean("calls"),
      meanTriangles: mean("triangles"),
    };
  };

  const summary = [summarize("All", frames)];
  for (const level of new Set(frames.map((r) => r.level))) {
    const { pixelRatio, samples } = dynres.levels[level];
    const label = `Q${level} (${pixelRatio}× DPR, ${samples}× requested MSAA)`;
    summary.push(
      summarize(
        label,
        frames.filter((r) => r.level === level),
      ),
    );
  }
  console.log(game.world, game.look.current.id, `${canvas.width}×${canvas.height} final buffer`, { changes });
  console.table(summary);
})();
