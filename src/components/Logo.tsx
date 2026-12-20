/**
 * The mark beside the brand name: a lens over a rising line. Decorative, so
 * it is hidden from assistive technology; the name next to it is the label.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false" className={className}>
      <rect width="24" height="24" rx="6" fill="#50d2c1" />
      <circle cx="10.75" cy="10.75" r="5.25" stroke="#04201c" strokeWidth="2" />
      <path d="M14.75 14.75 19 19" stroke="#04201c" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M8.25 12.25 10 10.5l1.4 1.4 2.1-2.4"
        stroke="#04201c"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
