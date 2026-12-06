// Logo English Syllabus: chữ H + nút Play trên ô xanh đen (đổi màu ô qua biến --logo-bg)
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <rect width="200" height="200" rx="52" fill="var(--logo-bg, #18224a)" />
      <rect x="38" y="48" width="26" height="104" rx="13" fill="#b8fb79" />
      <rect x="94" y="48" width="26" height="104" rx="13" fill="#b8fb79" />
      <rect x="50" y="87" width="58" height="26" rx="6" fill="#b8fb79" />
      <path d="M134 75c0-8 9-13 16-9l35 21c7 4 7 15 0 19l-35 21c-7 4-16-1-16-9z" fill="#ffb3c7" />
      <circle cx="160" cy="45" r="8" fill="#92dcff" />
      <path d="M152 144l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#ffd36b" />
    </svg>
  );
}
