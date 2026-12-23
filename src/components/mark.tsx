/** The logo: a shutter with a pay slip coming out. Every edge sits on a whole pixel at 16 px. Keep in step with `app/icon.svg`. */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#0a3527" />
      <path fill="#8fb8a2" d="M4 6h24v4H4zM4 12h24v4H4z" />
      <path fill="#fbf6ea" d="M10 18h12v10H10z" />
      <path fill="#0a3527" d="M12 22h8v2h-8z" />
    </svg>
  );
}
