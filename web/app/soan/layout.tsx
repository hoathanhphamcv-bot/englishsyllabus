'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { RequireTeacher, useMe } from '@/components/Auth';

const TABS = [{ href: '/soan', label: 'Tổng quan' }, { href: '/soan/nhap-word', label: 'Nhập từ Word' }, { href: '/soan/kiem-tra', label: 'Kiểm tra' }, { href: '/soan/khoi', label: 'Khối lớp' }, { href: '/soan/danh-muc', label: 'Danh mục' }, { href: '/soan/ca-day', label: 'Ca dạy' }, { href: '/soan/ket-qua', label: 'Kết quả trận' }];

/** Thanh tab khu soạn bài; admin có thêm tab Tài khoản (kèm số tài khoản chờ duyệt) */
function SoanTabs() {
  const path = usePathname() || '';
  const me = useMe();
  const [pending, setPending] = useState(0);
  useEffect(() => {
    if (!me?.isAdmin || me.profile.legacy) return;
    sb.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending').then(({ count }) => setPending(count || 0));
  }, [me?.isAdmin, me?.profile.legacy, path]);
  const tabs = me?.isAdmin ? [...TABS, { href: '/soan/tai-khoan', label: 'Tài khoản' }] : TABS;
  return (
    <div className="wrap" style={{ paddingTop: 8 }}>
      <nav className="tabs" aria-label="Khu soạn bài">
        {tabs.map(t => {
          const on = t.href === '/soan' ? path === '/soan' || path.startsWith('/soan/bai') : path.startsWith(t.href);
          return <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined}>{t.label}{t.href === '/soan/tai-khoan' && pending > 0 && <span className="badge-n" aria-label={`${pending} chờ duyệt`}>{pending}</span>}</Link>;
        })}
      </nav>
    </div>
  );
}

export default function SoanLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireTeacher>
      <SoanTabs />
      {children}
    </RequireTeacher>
  );
}
