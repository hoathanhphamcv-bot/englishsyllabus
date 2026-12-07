'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { showLogin, useProfile, useSession } from './Auth';
import { Icon } from './Icon';
import { LogoMark } from './Logo';

const KEY = 'side-collapsed';
/** Các trang toàn màn hình (chơi, dạy, in, tự luyện, làm bài kiểm tra) không có menu */
export const HIDE_SIDE = /^\/(play|day|luyen|in\/|kiem-tra\/)/;

type Item = { href: string; label: string; icon: string; c: string };
const MAIN: Item[] = [
  { href: '/', label: 'Trang chủ', icon: 'school', c: '#92dcff' },
  { href: '/tro-choi', label: 'Trò chơi', icon: 'play', c: '#b8fb79' },
  { href: '/mau', label: 'Mẫu trò chơi', icon: 'puzzle', c: '#ffb3c7' },
  { href: '/kiem-tra', label: 'Kiểm tra', icon: 'exam', c: '#ffd36b' },
];
const TEACH: Item[] = [
  { href: '/soan', label: 'Tổng quan', icon: 'board', c: '#b8fb79' },
  { href: '/soan/nhap-word', label: 'Nhập từ Word', icon: 'wordimp', c: '#8fb4ff' },
  { href: '/soan/kiem-tra', label: 'Bài kiểm tra', icon: 'aplus', c: '#ffd36b' },
  { href: '/soan/khoi', label: 'Khối lớp', icon: 'gradcap', c: '#c9b6ff' },
  { href: '/soan/danh-muc', label: 'Danh mục', icon: 'catalog', c: '#9be7ff' },
  { href: '/soan/ca-day', label: 'Ca dạy', icon: 'calendar', c: '#ffcf7a' },
  { href: '/soan/ket-qua', label: 'Kết quả trận', icon: 'trophy', c: '#ffbf80' },
];
const ACC: Item = { href: '/soan/tai-khoan', label: 'Tài khoản GV', icon: 'teacher', c: '#7fe0c4' };
const NEWACC: Item = { href: '/soan/tao-tai-khoan', label: 'Tạo tài khoản', icon: 'userplus', c: '#ff9fb8' };

function isOn(path: string, href: string) {
  if (href === '/') return path === '/' || path.startsWith('/k/') || path.startsWith('/b/');
  if (href === '/soan') return path === '/soan' || path.startsWith('/soan/bai');
  if (href === '/kiem-tra') return path === '/kiem-tra';
  return path === href || path.startsWith(href + '/');
}

/** Menu dọc bên trái: mở rộng (icon + chữ) hoặc thu gọn (chỉ icon). Trên điện thoại là ngăn kéo mở bằng nút ☰ ở thanh trên. */
export default function Sidebar() {
  const path = usePathname() || '/';
  const session = useSession();
  const { profile } = useProfile(session);
  const [mini, setMini] = useState(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const hidden = HIDE_SIDE.test(path);
  const teacher = !!profile && profile.status === 'active';
  const admin = teacher && profile!.role === 'admin';

  useEffect(() => { try { setMini(localStorage.getItem(KEY) === '1'); } catch { /* bỏ qua */ } }, []);
  useEffect(() => { document.documentElement.dataset.side = hidden ? 'none' : mini ? 'mini' : 'full'; }, [hidden, mini]);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    const h = () => setOpen(o => !o);
    window.addEventListener('side:toggle', h); return () => window.removeEventListener('side:toggle', h);
  }, []);
  useEffect(() => {
    if (!admin || profile?.legacy) return;
    sb.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending').then(({ count }) => setPending(count || 0));
  }, [admin, profile?.legacy, path]);

  if (hidden) return null;
  const toggle = () => setMini(m => { const v = !m; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* bỏ qua */ } return v; });
  const link = (it: Item, badge = 0) => {
    const on = isOn(path, it.href);
    return (
      <Link key={it.href} href={it.href} style={{ ['--ic' as string]: it.c }} className={'side-link' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined} title={mini ? it.label : undefined}>
        <span className="side-ico"><Icon name={it.icon} size={20} />{badge > 0 && <i className="side-dot" aria-hidden="true" />}</span>
        <span className="side-txt">{it.label}</span>
        {badge > 0 && <span className="badge-n side-badge" aria-label={`${badge} chờ duyệt`}>{badge}</span>}
      </Link>
    );
  };
  const name = profile ? profile.full_name || showLogin(profile.email) : '';

  return (
    <>
      <aside className={'side' + (mini ? ' mini' : '') + (open ? ' open' : '')} aria-label="Menu chính">
        <div className="side-head">
          <Link href="/" className="side-brand" title="English Syllabus"><LogoMark size={44} className="side-logo" /><span className="side-txt"><b>Syllabus</b></span></Link>
          <button className="side-close" onClick={() => setOpen(false)} aria-label="Đóng menu"><Icon name="close" size={20} /></button>
        </div>
        <nav className="side-nav">
          <p className="side-h"><span className="side-txt">Học tập</span></p>
          {MAIN.map(it => link(it))}
          {teacher ? <>
            <p className="side-h"><span className="side-txt">Soạn bài</span></p>
            {TEACH.map(it => link(it))}
            {admin && <>
              <p className="side-h"><span className="side-txt">Quản trị</span></p>
              {link(NEWACC)}
              {link(ACC, pending)}
            </>}
          </> : link({ href: '/soan', label: session ? 'Soạn bài' : 'Soạn bài (giáo viên)', icon: 'bookpen', c: '#b8fb79' })}
        </nav>
        {!teacher && <div className="side-card" aria-hidden={mini}>
          <svg viewBox="0 0 120 70" width="96" height="56" aria-hidden="true">
            <path d="M60 22c-12-8-30-9-48-6v40c18-3 36-2 48 6 12-8 30-9 48-6V16c-18-3-36-2-48 6z" fill="#2c3a70" />
            <path d="M60 22c-10-6-24-7-40-5v34c16-2 30-1 40 5z" fill="#92dcff" /><path d="M60 22c10-6 24-7 40-5v34c-16-2-30-1-40 5z" fill="#ffb3c7" />
            <path d="M60 22v34" stroke="#18224a" stroke-width="2.5" />
            <path d="M28 28h20M28 35h16M72 28h20M72 35h14" stroke="#18224a" stroke-width="3" stroke-linecap="round" opacity=".35" />
            <path d="M60 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#ffd36b" /><circle cx="22" cy="8" r="3" fill="#b8fb79" /><circle cx="102" cy="6" r="2.5" fill="#92dcff" />
          </svg>
          <b>Học mà chơi, chơi mà học!</b>
          <small>Chọn bài, chiếu trò chơi lên màn hình và chia đội thi đấu.</small>
        </div>}
        <div className="side-foot">
          {teacher && <div className="side-user" title={mini ? name : undefined}>
            <span className="avatar" aria-hidden="true">{(name[0] || 'G').toUpperCase()}</span>
            <span className="side-txt"><b>{name}</b><small>{admin ? 'Admin' : 'Giáo viên'}</small></span>
            <button className="side-out" onClick={() => sb.auth.signOut()} title="Đăng xuất" aria-label="Đăng xuất"><Icon name="logout" size={18} /></button>
          </div>}
          <button className="side-toggle" onClick={toggle} aria-expanded={!mini} title={mini ? 'Mở rộng menu' : 'Thu gọn menu'}>
            <Icon name={mini ? 'expand' : 'collapse'} size={20} /><span className="side-txt">Thu gọn</span>
          </button>
        </div>
      </aside>
      {open && <div className="side-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />}
    </>
  );
}
