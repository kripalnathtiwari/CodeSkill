export default function GlobalLoader({ inline = false }: { inline?: boolean }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={
        inline
          ? "flex min-h-[60vh] w-full flex-col items-center justify-center gap-4 sm:gap-5 px-4"
          : "fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 sm:gap-5 bg-surface px-4"
      }
    >
      <img
        src="/favicon.svg"
        alt="CodeSkill Logo"
        className="h-12 w-12 sm:h-14 sm:w-14 object-contain"
      />
      <svg
        className="h-8 w-8 sm:h-9 sm:w-9 animate-spin text-primary"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="18"
          cy="18"
          r="14"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="3.5"
        />
        <path
          d="M18 4a14 14 0 0 1 14 14"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
