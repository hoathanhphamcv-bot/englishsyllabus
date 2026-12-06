'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './Icon';
import { LogoMark } from './Logo';
import { NavAccount } from './NavAccount';

const LINKS = [
  { href: '/', label: 'Trang chủ' },
  { href: '/tro-choi', label: 'Trò chơi' },
  { href: '/mau', label: 'Mẫu trò chơi' },
  { href: '/kiem-tra', label: 'Kiểm tra' },
  { href: '/soan', label: 'Soạn bài' },
];

export default function Nav() {
  const path = usePathname() || '/';
  // màn hình chơi, dạy, in và tự luyện dùng toàn bộ màn hình
  if (['/play', '/day', '/in/', '/luyen', '/kiem-tra/'].some(p => path.startsWith(p))) return null;
  const active = (h: string) => (h === '/' ? path === '/' || path.startsWith('/k/') || path.startsWith('/b/') : path.startsWith(h));
  return (
    <header className="nav">
      <div className="wrap">
        <button className="nav-menu" onClick={() => window.dispatchEvent(new Event('side:toggle'))} aria-label="Mở menu"><Icon name="menu" size={22} /></button>
        <Link href="/" className="brand"><LogoMark size={36} className="brand-mark" />English <b>Syllabus</b></Link>
        <nav aria-label="Điều hướng chính">
          {LINKS.map(l => <Link key={l.href} href={l.href} aria-current={active(l.href) ? 'page' : undefined}>{l.label}</Link>)}
        </nav>
        <NavAccount />
      </div>
    </header>
  );
}
