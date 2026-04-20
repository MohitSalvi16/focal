const WIDTH = 320;
const HEIGHT = 80;
const PADDING = 4;

/**
 * Pure-SVG sparkline of focus score over time. No chart library,
 * so our bundle stays tiny.
 */
export default function TrendChart({ data, ariaLabel = 'Focus score over time' }) {
  if (!data || data.length < 2) {
    return (
      <div className="trend-empty" aria-label={ariaLabel}>
        Building trend…
      </div>
    );
  }

  const scores = data.map((d) => d.s);
  const min = 0;
  const max = 100;
  const stepX = (WIDTH - PADDING * 2) / Math.max(1, data.length - 1);

  const points = scores.map((s, i) => {
    const x = PADDING + i * stepX;
    const y = PADDING + (HEIGHT - PADDING * 2) * (1 - (s - min) / (max - min));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const pathD = `M${points.join(' L')}`;
  const areaD = `${pathD} L${(PADDING + (data.length - 1) * stepX).toFixed(1)},${HEIGHT - PADDING} L${PADDING},${HEIGHT - PADDING} Z`;

  return (
    <svg
      className="trend-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={ariaLabel}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="fgFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(96,165,250,0.45)" />
          <stop offset="100%" stopColor="rgba(96,165,250,0)" />
        </linearGradient>
      </defs>
      <path d={areaD} fill="url(#fgFill)" stroke="none" />
      <path d={pathD} fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
