export default function MemoryTree({ milestones }: { milestones: number }) {
  const leaves = Array.from({ length: Math.min(milestones, 24) }, (_, i) => {
    const angle = (i / 24) * Math.PI * 2;
    const r = 34 + (i % 3) * 12;
    return { x: 100 + Math.cos(angle) * r, y: 70 + Math.sin(angle) * (r * 0.6) };
  });
  return (
    <svg
      viewBox="0 0 200 200"
      className="w-64 h-64"
      role="img"
      aria-label={`Memory tree with ${milestones} leaves`}
    >
      <rect x="92" y="110" width="16" height="70" rx="6" fill="#78350f" />
      <circle cx="100" cy="80" r="52" fill="#065f46" />
      {leaves.map((l, i) => (
        <circle key={i} cx={l.x} cy={l.y} r="7" fill="#34d399" />
      ))}
    </svg>
  );
}
