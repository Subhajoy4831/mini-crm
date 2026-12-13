export function Mark({
  size = 38,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const icon = Math.round(size * (22 / 38));
  return (
    <span
      className={`grid shrink-0 place-items-center bg-white shadow-[0_6px_18px_rgba(0,0,0,.25)] ${className}`}
      style={{ width: size, height: size, borderRadius: size < 36 ? 9 : 11 }}
    >
      <svg width={icon} height={icon} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 18V7l8 6 8-6v11"
          stroke="#0f7a50"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="4.5" r="2.5" fill="#12c070" />
      </svg>
    </span>
  );
}
