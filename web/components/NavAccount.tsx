'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { showLogin, useProfile, useSession } from './Auth';
import { Icon } from './Icon';

/** Nút tài khoản ở góc phải thanh trên: chưa đăng nhập → biểu tượng đăng nhập; đã đăng nhập → ảnh đại diện + menu */
export function NavAccount() {
  const session = useSession();
  const { profile } = useProfile(session);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const path = usePathname();

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', click); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', click); document.removeEventListener('keydown', key); };
  }, [open]);

  if (session === undefined) return <span className="nav-acc ghost" aria-hidden="true" />;
  if (!session) return <Link href="/soan" className="nav-acc" title="Đăng nhập" aria-label="Đăng nhập"><Icon name="usercircle" size={24} /></Link>;

  const name = profile?.full_name || showLogin(session.user.email);
  const admin = profile?.role === 'admin' && profile.status === 'active';
  const active = profile?.status === 'active';
  return (
    <div className="nav-acc-wrap" ref={box}>
      <button className="nav-acc on" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="menu" title={name}>
        <span className="avatar" aria-hidden="true">{(name[0] || 'G').toUpperCase()}</span>
        <span className="sr-only">Tài khoản của {name}</span>
      </button>
      {open && (
        <div className="acc-pop" role="menu">
          <div className="acc-pop-head">
            <span className="avatar" aria-hidden="true">{(name[0] || 'G').toUpperCase()}</span>
            <span><b>{name}</b><small>{showLogin(session.user.email)}</small></span>
          </div>
          <span className={'chip ' + (admin ? 'role-admin' : '')}>{admin ? 'Admin' : profile?.status === 'pending' ? 'Chờ duyệt' : profile?.status === 'locked' ? 'Đã khóa' : 'Giáo viên'}</span>
          <nav>
            <Link href="/soan" role="menuitem"><Icon name="board" size={18} />Khu soạn bài</Link>
            {admin && <Link href="/soan/tao-tai-khoan" role="menuitem"><Icon name="userplus" size={18} />Tạo tài khoản</Link>}
            {admin && <Link href="/soan/tai-khoan" role="menuitem"><Icon name="teacher" size={18} />Quản lý tài khoản</Link>}
            {active && <Link href="/soan/mat-khau" role="menuitem"><Icon name="key" size={18} />Đổi mật khẩu</Link>}
            <button role="menuitem" onClick={() => { setOpen(false); sb.auth.signOut(); }}><Icon name="logout" size={18} />Đăng xuất</button>
          </nav>
        </div>
      )}
    </div>
  );
}
