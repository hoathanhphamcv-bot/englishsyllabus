/** Bộ biểu tượng nét đơn (24×24), màu theo currentColor */
const P: Record<string, React.ReactNode> = {
  lixi: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M5 7l7 5 7-5" /><circle cx="12" cy="14" r="2" /></>,
  flashcard: <><rect x="3" y="6" width="14" height="14" rx="2" /><path d="M7 6V4h14v14h-4" /></>,
  quiz: <><path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 1-1 1.7V15" /><circle cx="12" cy="18.5" r=".6" fill="currentColor" /><circle cx="12" cy="12" r="9.5" /></>,
  matching: <><rect x="3" y="4" width="7" height="6" rx="1.5" /><rect x="14" y="14" width="7" height="6" rx="1.5" /><path d="M10 7h4a3 3 0 0 1 3 3v4" /></>,
  hangman: <><path d="M4 20h7M7 20V4h9v3" /><circle cx="16" cy="10" r="2.5" /><path d="M16 12.5V17M13.5 15h5" /></>,
  wheel: <><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" /></>,
  cook: <><path d="M4 11h16v2a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7z" /><path d="M2 11h20" /><path d="M9 4c0 1.5 1 1.5 1 3M13 4c0 1.5 1 1.5 1 3" /></>,
  html: <><path d="M6 13h12v5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" /><path d="M7.5 13a3.5 3.5 0 1 1 2.2-6.2 3.5 3.5 0 0 1 4.6 0A3.5 3.5 0 1 1 16.5 13" /></>,
  plan: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  print: <><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></>,
  share: <><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6" /></>,
  play: <path d="M7 4.5v15l12-7.5z" />,
  teach: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v4M8 20h8" /><path d="m10 8 4 2-4 2z" /></>,
  ai: <><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /><path d="M12 7.5 13.4 10.6 16.5 12l-3.1 1.4L12 16.5l-1.4-3.1L7.5 12l3.1-1.4z" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 17-5-5-9 8" /></>,
  audio: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="m5 12 4.5 4.5L19 7" />,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18.5h2" /></>,
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19a2 2 0 0 1 2-2h13" /></>,
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />,
  next: <path d="m9 5 7 7-7 7" />,
  up: <path d="m5 15 7-7 7 7" />,
  down: <path d="m5 9 7 7 7-7" />,
  prev: <path d="m15 5-7 7 7 7" />,
  pause: <path d="M8 5v14M16 5v14" />,
  reset: <><path d="M4 12a8 8 0 1 0 2.5-5.8" /><path d="M4 4v4h4" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  upload: <path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />,
  download: <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></>,
  lock: <><rect x="4.5" y="10.5" width="15" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /><path d="M12 14.5v2" /></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeoff: <><path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.7 3.4M6.6 6.6C4 8.3 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.8-1.4" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" /></>,
  logout: <><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M10 16l-4-4 4-4M6 12h10" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 20a8 8 0 0 1 16 0" /></>,
  home: <><path d="M3.5 11 12 4l8.5 7" /><path d="M6 9.5V20h12V9.5" /></>,
  school: <><path d="M3 21h18" /><path d="M5 21V10.5L12 6l7 4.5V21" /><path d="M10 21v-4.5h4V21" /><path d="M12 6V2.5h3.5" /><circle cx="12" cy="11.5" r="1.6" /></>,
  puzzle: <path d="M10 3.8a2 2 0 0 1 4 0V5h4a1 1 0 0 1 1 1v4h-1.2a2 2 0 0 0 0 4H19v4a1 1 0 0 1-1 1h-4v-1.2a2 2 0 0 0-4 0V19H6a1 1 0 0 1-1-1v-4h1.2a2 2 0 0 0 0-4H5V6a1 1 0 0 1 1-1h4z" />,
  exam: <><rect x="5" y="4.5" width="14" height="16.5" rx="2" /><path d="M9 4.5V3h6v1.5a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z" /><path d="m8.8 13.2 2.2 2.2 4.2-4.4" /></>,
  board: <><rect x="3" y="3.5" width="18" height="12.5" rx="1.5" /><path d="M7.5 20.5 9 16M16.5 20.5 15 16" /><path d="M6.5 7.5h7M6.5 10.5h4.5" /><path d="M16 12.5h2" /></>,
  wordimp: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="m8.3 12 1.3 5 1.9-3.6 1.9 3.6 1.3-5" /></>,
  aplus: <><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4" /><path d="m8.5 17 2.2-6.5 2.2 6.5M9.2 15h3" /><path d="M16 11.5v3.5M14.3 13.2h3.4" /></>,
  coins: <><ellipse cx="9" cy="7" rx="5.5" ry="2.5" /><path d="M3.5 7v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V7" /><path d="M9.5 13.4V17c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4" /><ellipse cx="15" cy="13" rx="5.5" ry="2.5" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /><path d="m9 14.5 2 2 4-4" /></>,
  catalog: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 8.5h.01M7 12h.01M7 15.5h.01M10.5 8.5H17M10.5 12H17M10.5 15.5H17" /></>,
  gradcap: <><path d="M2 9.5 12 5l10 4.5-10 4.5z" /><path d="M6 11.3V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.7" /><path d="M22 9.5v5" /></>,
  trophy: <><path d="M8 4h8v5.5a4 4 0 0 1-8 0z" /><path d="M8 6H5.2a3 3 0 0 0 3 4.2M16 6h2.8a3 3 0 0 1-3 4.2" /><path d="M12 13.5V16M9 20.5h6M10 16h4l.5 4.5h-5z" /></>,
  teacher: <><circle cx="7.5" cy="8.5" r="2.6" /><path d="M3 20.5v-2.7a4.5 4.5 0 0 1 9 0v2.7" /><path d="M10.5 4h10.5v9.5h-6" /><path d="m11 12 3.2-2.2" /></>,
  bookpen: <><path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z" /><path d="M12 6.5V19.5" /></>,
  userplus: <><circle cx="9" cy="8" r="3.8" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M19 8v6M16 11h6" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2" /></>,
  login: <><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M14 16l4-4-4-4M18 12H8" /></>,
  usercircle: <><circle cx="12" cy="12" r="9.5" /><circle cx="12" cy="10" r="3.2" /><path d="M6.2 18.6a6.6 6.6 0 0 1 11.6 0" /></>,
  crossword: <><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="9" y="3" width="6" height="6" rx="1" /><rect x="9" y="9" width="6" height="6" rx="1" /><rect x="9" y="15" width="6" height="6" rx="1" /><rect x="15" y="9" width="6" height="6" rx="1" /></>,
  connect: <><circle cx="5" cy="6" r="2" /><circle cx="5" cy="18" r="2" /><circle cx="19" cy="6" r="2" /><circle cx="19" cy="18" r="2" /><path d="M7 6c6 0 4 12 10 12M7 18c6 0 4-12 10-12" /></>,
  bubble: <><circle cx="8" cy="8" r="4" /><circle cx="17" cy="7" r="3" /><circle cx="15.5" cy="15" r="2.5" /><path d="M12 22v-4M9 22h6" /></>,
  wordwall: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m6.5 9 1.8 6 1.7-4.5 1.7 4.5 1.8-6" /><path d="M15.5 9h3M15.5 12h3M15.5 15h3" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></>,
  collapse: <><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><path d="M9 4v16M15.5 10 13.5 12l2 2" /></>,
  expand: <><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><path d="M9 4v16M13.5 10l2 2-2 2" /></>,
};

export function Icon({ name, size = 20, label }: { name: string; size?: number; label?: string }) {
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {P[name] || P.book}
    </svg>
  );
}

/** Biểu tượng của từng mẫu trò chơi, đặt trong ô màu */
export function GameBadge({ tpl }: { tpl: string }) {
  return <span className={`gbadge t-${tpl}`}><Icon name={tpl} size={22} /></span>;
}
