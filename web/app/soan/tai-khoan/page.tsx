'use client';
import { PageHead } from '@/components/PageHead';
import { useState } from 'react';
import Link from 'next/link';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { fmtDate, fold } from '@/lib/util';
import type { Profile } from '@/lib/types';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { showLogin, useMe } from '@/components/Auth';

type Count = { owner_id: string | null };
const STATUS: Record<Profile['status'], string> = { pending: 'Chờ duyệt', active: 'Đang hoạt động', locked: 'Đã khóa' };

export default function Accounts() {
  const me = useMe();
  const { data, error, reload } = useLoad(async () => {
    const [users, lessons, games, tests] = await Promise.all([
      must(sb.from('profiles').select('*').order('created_at', { ascending: false })),
      must(sb.from('lessons').select('owner_id')),
      must(sb.from('games').select('owner_id')),
      sb.from('tests').select('owner_id').then(r => (r.error ? [] : r.data || [])),
    ]);
    return { users: users as Profile[], lessons: lessons as Count[], games: games as Count[], tests: tests as Count[] };
  }, []);
  const [tab, setTab] = useState<'all' | Profile['status']>('all');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ text: string; kind?: 'ok' | 'err' }>({ text: '' });

  if (!me?.isAdmin) return <main className="wrap page stack"><PageHead crumbs={[{ label: 'Quản trị' }, { label: 'Tài khoản giáo viên' }]} title="Tài khoản giáo viên" icon="teacher" /><p className="readonly-note"><Icon name="lock" size={18} />Chỉ admin được quản lý tài khoản.</p></main>;
  if (error) return <main className="wrap page"><Msg text={/profiles|schema cache|relation/i.test(error) ? 'Chưa bật phân quyền trên Supabase. Chạy file supabase/012_phan_quyen.sql trong SQL Editor một lần rồi tải lại trang.' : error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  const { users, lessons, games, tests } = data;
  const cnt = (list: Count[], id: string) => list.filter(x => x.owner_id === id).length;
  const by = (s: Profile['status']) => users.filter(u => u.status === s).length;
  const rows = users.filter(u => (tab === 'all' || u.status === tab) && (!q || fold(u.full_name + ' ' + u.email).includes(fold(q))));

  const set = async (u: Profile, role: Profile['role'], status: Profile['status'], done: string) => {
    if (role !== u.role && role === 'admin' && !confirm(`Cho ${u.full_name || u.email} quyền ADMIN? Admin sửa được mọi bài và quản lý được mọi tài khoản.`)) return;
    if (status === 'locked' && !confirm(`Khóa tài khoản ${u.full_name || u.email}? Người này sẽ không vào được khu soạn bài nữa (bài đã soạn vẫn giữ nguyên).`)) return;
    setBusy(u.id); setMsg({ text: '' });
    const { error: e } = await sb.rpc('admin_set_user', { p_id: u.id, p_role: role, p_status: status });
    setBusy('');
    if (e) setMsg({ text: e.message, kind: 'err' }); else { setMsg({ text: done, kind: 'ok' }); reload(); }
  };

  return (
    <main className="wrap page stack">
      <PageHead crumbs={[{ label: 'Quản trị' }, { label: 'Tài khoản giáo viên' }]} title="Tài khoản giáo viên" icon="teacher" tone="#0e7fbd"
        sub="Duyệt giáo viên mới đăng ký, khóa tài khoản, cấp quyền admin. Mỗi giáo viên chỉ sửa được bài do mình tạo; admin sửa được tất cả."
        right={<Link className="btn" href="/soan/tao-tai-khoan"><Icon name="userplus" size={18} />Tạo tài khoản</Link>} />
      <Msg text={msg.text} kind={msg.kind} />
      <div className="kt-stats">
        <div><b>{by('pending')}</b><span>Chờ duyệt</span></div>
        <div><b>{by('active')}</b><span>Đang hoạt động</span></div>
        <div><b>{users.filter(u => u.role === 'admin').length}</b><span>Admin</span></div>
        <div><b>{by('locked')}</b><span>Đã khóa</span></div>
      </div>
      <div className="row between">
        <div className="acc-tabs" role="tablist" aria-label="Lọc theo trạng thái">
          {([['all', 'Tất cả'], ['pending', 'Chờ duyệt'], ['active', 'Đang hoạt động'], ['locked', 'Đã khóa']] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {l}{k === 'pending' && by('pending') > 0 && <span className="badge-n">{by('pending')}</span>}
            </button>
          ))}
        </div>
        <label className="f" style={{ minWidth: 260 }}><span className="sr-only">Tìm</span><input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm tên hoặc email" /></label>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t">
          <thead><tr><th>Giáo viên</th><th>Vai trò</th><th>Trạng thái</th><th>Đăng ký</th><th>Đã soạn</th><th>Thao tác</th></tr></thead>
          <tbody>
            {rows.map(u => {
              const self = u.id === me.profile.id, b = busy === u.id;
              return (
                <tr key={u.id} className={u.status === 'pending' ? 'draft' : ''}>
                  <td><b>{u.full_name || '(chưa có tên)'}</b>{self && <span className="chip" style={{ marginLeft: 6 }}>Bạn</span>}<br /><span className="small muted">{showLogin(u.email)}</span></td>
                  <td><span className={'chip ' + (u.role === 'admin' ? 'role-admin' : '')}>{u.role === 'admin' ? 'Admin' : 'Giáo viên'}</span></td>
                  <td><span className={'chip ' + (u.status === 'active' ? 'ok' : 'warn')}>{STATUS[u.status]}</span></td>
                  <td className="small">{u.created_at ? fmtDate(u.created_at) : '—'}</td>
                  <td className="small">{cnt(lessons, u.id)} bài · {cnt(games, u.id)} trò chơi · {cnt(tests, u.id)} đề</td>
                  <td>
                    {self ? <span className="small muted">—</span> : <div className="row" style={{ gap: 6 }}>
                      {u.status !== 'active' && <button className="btn small" disabled={b} onClick={() => set(u, u.role, 'active', `Đã duyệt ${u.full_name || u.email}.`)}><Icon name="check" size={14} />{u.status === 'locked' ? 'Mở khóa' : 'Duyệt'}</button>}
                      {u.status !== 'locked' && <button className="btn danger small" disabled={b} onClick={() => set(u, u.role, 'locked', `Đã khóa ${u.full_name || u.email}.`)}><Icon name="lock" size={14} />{u.status === 'pending' ? 'Từ chối' : 'Khóa'}</button>}
                      {u.status === 'active' && (u.role === 'admin'
                        ? <button className="btn ghost small" disabled={b} onClick={() => set(u, 'teacher', u.status, `${u.full_name || u.email} giờ là giáo viên.`)}>Bỏ quyền admin</button>
                        : <button className="btn ghost small" disabled={b} onClick={() => set(u, 'admin', u.status, `${u.full_name || u.email} giờ là admin.`)}>Cấp quyền admin</button>)}
                    </div>}
                  </td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={6} className="muted">Không có tài khoản nào{tab === 'pending' ? ' đang chờ duyệt' : ''}.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="small muted">Muốn xóa hẳn một tài khoản: vào Supabase → Authentication → Users. Khóa tài khoản là đủ để chặn đăng nhập vào khu soạn bài; bài đã soạn vẫn giữ và admin vẫn sửa được.</p>
    </main>
  );
}
