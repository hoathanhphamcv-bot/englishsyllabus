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
  { href: '/soan/lop-hoc', label: 'Lớp học', icon: 'users', c: '#a6f0b8' },
  { href: '/soan/ket-qua', label: 'Kết quả trận', icon: 'trophy', c: '#ffbf80' },
];
const ACC: Item = { href: '/soan/tai-khoan', label: 'Tài khoản GV', icon: 'teacher', c: '#7fe0c4' };
const NEWACC: Item = { href: '/soan/tao-tai-khoan', label: 'Tạo tài khoản', icon: 'userplus', c: '#ff9fb8' };

/** Nhóm menu xổ xuống (kiểu IMIS): tiêu đề in hoa + icon, bấm để mở / thu danh sách con */
type Group = { key: string; label: string; icon: string; items: Item[] };
const G_KEY = 'side-groups';
const LOP = ['/soan/ca-day', '/soan/lop-hoc', '/soan/ket-qua'];
const groupsFor = (teacher: boolean, admin: boolean): Group[] => [
  { key: 'hoc', label: 'Học tập', icon: 'school', items: MAIN },
  ...(teacher ? [
    { key: 'soan', label: 'Soạn bài', icon: 'bookpen', items: TEACH.filter(i => !LOP.includes(i.href)) },
    { key: 'lop', label: 'Lớp & ca dạy', icon: 'users', items: TEACH.filter(i => LOP.includes(i.href)) },
  ] : []),
  ...(admin ? [{ key: 'qt', label: 'Quản trị', icon: 'key', items: [NEWACC, ACC] }] : []),
];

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

  const [opened, setOpened] = useState<string[] | null>(null); // nhóm đang mở (nhớ trên máy)
  const groups = groupsFor(teacher, admin);
  const activeGroup = groups.find(g => g.items.some(i => isOn(path, i.href)))?.key;

  useEffect(() => { try { setMini(localStorage.getItem(KEY) === '1'); } catch { /* bỏ qua */ } }, []);
  useEffect(() => {
    let saved: string[] | null = null;
    try { const v = JSON.parse(localStorage.getItem(G_KEY) || 'null'); if (Array.isArray(v)) saved = v; } catch { /* bỏ qua */ }
    setOpened(saved ?? ['hoc', 'soan', 'lop', 'qt']);
  }, []);
  // nhóm chứa trang đang xem luôn mở
  useEffect(() => { if (activeGroup) setOpened(o => (o && !o.includes(activeGroup) ? [...o, activeGroup] : o)); }, [activeGroup, path, opened === null]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (opened) try { localStorage.setItem(G_KEY, JSON.stringify(opened)); } catch { /* bỏ qua */ } }, [opened]);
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
  const badgeOf = (it: Item) => (it === ACC ? pending : 0);
  const flat = mini && !open; // menu thu gọn (chỉ icon) trên máy tính: không chia nhóm xổ xuống
  const toggleGroup = (k: string) => setOpened(o => (o || []).includes(k) ? (o || []).filter(x => x !== k) : [...(o || []), k]);
  const group = (g: Group) => {
    const isOpen = opened ? opened.includes(g.key) : true;
    const has = g.key === activeGroup, n = g.items.reduce((a, it) => a + badgeOf(it), 0);
    return (
      <div key={g.key} className={'side-grp' + (isOpen ? ' open' : '') + (has ? ' has' : '')}>
        <button type="button" className="side-gh" onClick={() => toggleGroup(g.key)} aria-expanded={isOpen} aria-controls={'side-g-' + g.key}>
          <span className="side-gi"><Icon name={g.icon} size={19} />{n > 0 && !isOpen && <i className="side-dot" aria-hidden="true" />}</span>
          <span className="side-txt">{g.label}</span>
          <span className="side-chev"><Icon name={isOpen ? 'down' : 'next'} size={15} /></span>
        </button>
        {isOpen && (
          <ul className="side-sub" id={'side-g-' + g.key}>
            {g.items.map(it => {
              const on = isOn(path, it.href), b = badgeOf(it);
              return (
                <li key={it.href}>
                  <Link href={it.href} className={'side-sl' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined} style={{ ['--ic' as string]: it.c }}>
                    <span className="side-si"><Icon name={it.icon} size={16} /></span>
                    <span className="side-sl-t">{it.label}</span>
                    {b > 0 && <span className="badge-n side-badge" aria-label={`${b} chờ duyệt`}>{b}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };
  // mục đơn ở cấp nhóm (không có danh sách con), ví dụ "Soạn bài" khi chưa đăng nhập
  const leaf = (it: Item) => {
    const on = isOn(path, it.href);
    return (
      <Link key={it.href} href={it.href} className={'side-gh side-leaf' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined}>
        <span className="side-gi"><Icon name={it.icon} size={19} /></span><span className="side-txt">{it.label}</span>
      </Link>
    );
  };
  const soanLeaf: Item = { href: '/soan', label: session ? 'Soạn bài' : 'Soạn bài (GV)', icon: 'bookpen', c: '#b8fb79' };

  return (
    <>
      <aside className={'side' + (mini ? ' mini' : '') + (open ? ' open' : '')} aria-label="Menu chính">
        <div className="side-head">
          <Link href="/" className="side-brand" title="English Syllabus"><LogoMark size={44} className="side-logo" /><span className="side-txt"><b>Syllabus</b></span></Link>
          <button className="side-close" onClick={() => setOpen(false)} aria-label="Đóng menu"><Icon name="close" size={20} /></button>
        </div>
        {flat ? (
          <nav className="side-nav">
            {groups.map(g => <div key={g.key} className="side-flat"><p className="side-h"><span className="side-txt">{g.label}</span></p>{g.items.map(it => link(it, badgeOf(it)))}</div>)}
            {!teacher && link(soanLeaf)}
          </nav>
        ) : (
          <nav className="side-nav side-tree">
            {groups.map(group)}
            {!teacher && leaf(soanLeaf)}
          </nav>
        )}
        {!teacher && <div className="side-card" aria-hidden={mini}>
          <svg viewBox="0 0 120 70" width="96" height="56" aria-hidden="true">
            <path d="M60 22c-12-8-30-9-48-6v40c18-3 36-2 48 6 12-8 30-9 48-6V16c-18-3-36-2-48 6z" fill="#2c3a70" />
            <path d="M60 22c-10-6-24-7-40-5v34c16-2 30-1 40 5z" fill="#92dcff" /><path d="M60 22c10-6 24-7 40-5v34c-16-2-30-1-40 5z" fill="#ffb3c7" />
            <path d="M60 22v34" stroke="#18224a" strokeWidth="2.5" />
            <path d="M28 28h20M28 35h16M72 28h20M72 35h14" stroke="#18224a" strokeWidth="3" strokeLinecap="round" opacity=".35" />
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
