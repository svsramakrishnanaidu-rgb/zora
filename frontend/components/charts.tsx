export type Point = { label: string; value: number };

function maxOf(data: Point[], floor = 1): number {
  return Math.max(floor, ...data.map((item) => item.value));
}

export function LineChart({ data, height = 120, label }: { data: Point[]; height?: number; label: string }) {
  if (data.length === 0) return <p className="caption-2 text-dim">No data yet.</p>;
  const width = 320;
  const max = maxOf(data);
  const stepX = data.length > 1 ? width / (data.length - 1) : width;
  const points = data.map((item, index) => `${Math.round(index * stepX)},${Math.round(height - (item.value / max) * (height - 16) - 8)}`);
  const area = `0,${height} ${points.join(" ")} ${width},${height}`;

  return (
    <figure>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="h-auto w-full">
        <title>{label}</title>
        <polygon points={area} fill="rgba(0,191,255,0.12)" />
        <polyline points={points.join(" ")} fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />
        {data.map((item, index) => (
          <circle
            key={`${item.label}-${index}`}
            cx={index * stepX}
            cy={height - (item.value / max) * (height - 16) - 8}
            r={2.5}
            fill="#38bdf8"
          >
            <title>{`${item.label}: ${item.value}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="sr-only">{data.map((item) => `${item.label}: ${item.value}`).join(", ")}</figcaption>
    </figure>
  );
}

export function BarChart({ data, height = 120, label, tone = "violet" }: { data: Point[]; height?: number; label: string; tone?: "violet" | "gold" | "mint" }) {
  if (data.length === 0) return <p className="caption-2 text-dim">No data yet.</p>;
  const max = maxOf(data);
  const colour = tone === "gold" ? "bg-[#ffd176]" : tone === "mint" ? "bg-[#53e6a0]" : "bg-[#c026ff]";
  return (
    <figure>
      <div role="img" aria-label={label} className="flex items-end gap-1" style={{ height }}>
        {data.map((item) => (
          <div key={item.label} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${item.label}: ${item.value}`}>
            <div className={`w-full rounded-t ${colour}`} style={{ height: Math.max(2, Math.round((item.value / max) * (height - 20))) }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1">
        {data.map((item) => (
          <span key={item.label} className="min-w-0 flex-1 truncate text-center text-[9px] text-dim">
            {item.label}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">{data.map((item) => `${item.label}: ${item.value}`).join(", ")}</figcaption>
    </figure>
  );
}

export function RadarChart({ data, size = 200 }: { data: Point[]; size?: number }) {
  if (data.length < 3) return <p className="caption-2 text-dim">Three topics are needed for a radar chart.</p>;
  const radius = size / 2 - 24;
  const centre = size / 2;
  const angle = (Math.PI * 2) / data.length;
  const point = (index: number, value: number) => {
    const r = (Math.max(0, Math.min(100, value)) / 100) * radius;
    return [centre + r * Math.cos(angle * index - Math.PI / 2), centre + r * Math.sin(angle * index - Math.PI / 2)];
  };
  const polygon = data.map((item, index) => point(index, item.value).join(",")).join(" ");
  const rings = [25, 50, 75, 100].map((level) => data.map((_, index) => point(index, level).join(",")).join(" "));

  return (
    <figure>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Skill radar chart" className="mx-auto h-auto w-full max-w-[240px]">
        <title>Skill radar: {data.map((item) => `${item.label} ${item.value}`).join(", ")}</title>
        {rings.map((points) => (
          <polygon key={points} points={points} fill="none" stroke="#4a2659" strokeWidth="1" />
        ))}
        {data.map((_, index) => {
          const [x, y] = point(index, 100);
          return <line key={index} x1={centre} y1={centre} x2={x} y2={y} stroke="#4a2659" strokeWidth="1" />;
        })}
        <polygon points={polygon} fill="rgba(192,38,255,0.22)" stroke="#c026ff" strokeWidth="2" />
        {data.map((item, index) => {
          const [x, y] = point(index, 118);
          return (
            <text key={item.label} x={x} y={y} fill="#ab97c0" fontSize="8" textAnchor="middle">
              {item.label.slice(0, 12)}
            </text>
          );
        })}
      </svg>
    </figure>
  );
}

export function Heatmap({ cells, label = "Activity heatmap" }: { cells: { day: string; value: number }[]; label?: string }) {
  const weeks: { day: string; value: number }[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  const tone = (value: number) =>
    value === 0 ? "bg-[#1c0e20]" : value === 1 ? "bg-[#3a1650]" : value === 2 ? "bg-[#5b1e7a]" : value === 3 ? "bg-[#8a2ec2]" : "bg-[#c026ff]";

  return (
    <figure>
      <div role="img" aria-label={`${label}: ${cells.filter((cell) => cell.value > 0).length} active days`} className="flex gap-1 overflow-x-auto">
        {weeks.map((week, index) => (
          <div key={index} className="flex flex-col gap-1">
            {week.map((cell) => (
              <span key={cell.day} className={`h-2.5 w-2.5 rounded-sm ${tone(cell.value)}`} title={`${cell.day}: ${cell.value}`} />
            ))}
          </div>
        ))}
      </div>
      <figcaption className="caption-5 mt-1 text-dim">Each square is a day. Brighter means more wins, reviews and focus sessions.</figcaption>
    </figure>
  );
}

export function Ring({ value, label, size = 88 }: { value: number; label: string; size?: number }) {
  const radius = size / 2 - 6;
  const circumference = Math.PI * 2 * radius;
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${label}: ${clamped}%`}>
        <title>{`${label}: ${clamped}%`}</title>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#3c2149" strokeWidth="7" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text x="50%" y="52%" textAnchor="middle" fill="#ffffff" fontSize="16" fontWeight="600">
          {clamped}
        </text>
      </svg>
      <figcaption className="caption-5 text-center text-dim">{label}</figcaption>
    </figure>
  );
}
