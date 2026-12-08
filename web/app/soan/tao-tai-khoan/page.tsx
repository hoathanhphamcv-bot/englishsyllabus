'use client';
import { PageHead } from '@/components/PageHead';
import { useState } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { Icon } from '@/components/Icon';
import { Msg } from '@/components/ui';
import { useMe } from '@/components/Auth';

type Role = 'teacher' | 'admin';
type Made = { name: string; email: string; password: string; role: Role };

/** Mật khẩu ngẫu nhiên dễ đọc (bỏ các ký tự dễ nhầm 0/O, 1/l/I) */
function randomPassword() {
  const A = 'abcdefghjkmnpqrstuvwxyz', D = '23456789', all = A + A.toUpperCase() + D;
  const pick = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  const chars = [pick(A.toUpperCase()), pick(D), ...Array.from({ length: 8 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

function errText(m: string) {
  if (/admin_create_user|schema cache|Could not find the function/i.test(m)) return 'Hệ thống chưa bật chức năng tạo tài khoản (cần chạy SQL 013 trên Supabase).';
  return m;
}

export default function CreateAccount() {
  const me = useMe();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState(() => randomPassword());
  const [role, setRole] = useState<Role>('teacher');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind?: 'ok' | 'err' }>({ text: '' });
  const [made, setMade] = useState<Made | null>(null);
  const [copied, setCopied] = useState(false);

  if (!me?.isAdmin) return <main className="wrap page stack"><PageHead crumbs={[{ label: 'Quản trị' }, { label: 'Tạo tài khoản' }]} title="Tạo tài khoản" icon="userplus" /><p className="readonly-note"><Icon name="lock" size={18} />Chỉ admin được tạo tài khoản.</p></main>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { setMsg({ text: 'Email chưa đúng dạng, ví dụ: ten@truong.edu.vn', kind: 'err' }); return; }
    if (password.length < 8) { setMsg({ text: 'Mật khẩu cần ít nhất 8 ký tự.', kind: 'err' }); return; }
    setBusy(true); setMsg({ text: '' });
    const { error } = await sb.rpc('admin_create_user', { p_email: em, p_password: password, p_full_name: name.trim(), p_role: role });
    setBusy(false);
    if (error) { setMsg({ text: errText(error.message), kind: 'err' }); return; }
    setMade({ name: name.trim() || em.split('@')[0], email: em, password, role }); setCopied(false);
  };
  const again = () => { setMade(null); setName(''); setEmail(''); setPassword(randomPassword()); setRole('teacher'); setMsg({ text: '' }); };
  const loginUrl = typeof window !== 'undefined' ? window.location.origin + '/soan' : '/soan';
  const copy = async () => {
    if (!made) return;
    const text = `Tài khoản English Syllabus\nĐăng nhập tại: ${loginUrl}\nEmail: ${made.email}\nMật khẩu: ${made.password}\n(Vào menu tài khoản → Đổi mật khẩu sau lần đăng nhập đầu tiên)`;
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  };

  return (
    <main className="wrap page stack acc-new" style={{ gap: 20 }}>
      <PageHead crumbs={[{ label: 'Quản trị' }, { label: 'Tài khoản giáo viên', href: '/soan/tai-khoan' }, { label: 'Tạo tài khoản' }]} title="Tạo tài khoản" icon="userplus" tone="#d6336c"
        sub={<>Tạo tài khoản cho giáo viên mới. Tài khoản dùng được ngay, không cần duyệt. Xem tất cả tài khoản ở <Link href="/soan/tai-khoan">Tài khoản giáo viên</Link>.</>} />

      {made ? (
        <section className="card acc-done">
          <div className="acc-done-ico"><Icon name="check" size={30} /></div>
          <h2>Đã tạo tài khoản cho {made.name}</h2>
          <p className="muted">Gửi thông tin dưới đây cho {made.role === 'admin' ? 'admin mới' : 'giáo viên'}. Mật khẩu chỉ hiện một lần ở màn hình này.</p>
          <dl className="acc-cred">
            <dt>Đăng nhập tại</dt><dd>{loginUrl}</dd>
            <dt>Email</dt><dd>{made.email}</dd>
            <dt>Mật khẩu</dt><dd className="mono">{made.password}</dd>
            <dt>Vai trò</dt><dd>{made.role === 'admin' ? 'Admin' : 'Giáo viên'}</dd>
          </dl>
          <div className="row">
            <button className="btn" onClick={copy}><Icon name="copy" size={18} />{copied ? 'Đã sao chép' : 'Sao chép thông tin'}</button>
            <button className="btn ghost" onClick={again}><Icon name="userplus" size={18} />Tạo tài khoản khác</button>
          </div>
        </section>
      ) : (
        <form className="card acc-form" onSubmit={submit}>
          <label className="f">Họ và tên
            <input className="in" value={name} onChange={e => setName(e.target.value)} placeholder="Ví dụ: Nguyễn Thị Hoa" maxLength={80} autoComplete="off" />
          </label>
          <label className="f">Email đăng nhập
            <input className="in" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="ten@truong.edu.vn" required autoComplete="off" />
          </label>
          <label className="f">Mật khẩu ban đầu
            <span className="acc-pw">
              <input className="in mono" value={password} onChange={e => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" spellCheck={false} />
              <button type="button" className="btn ghost small" onClick={() => setPassword(randomPassword())}><Icon name="reset" size={16} />Tạo ngẫu nhiên</button>
            </span>
            <small className="muted">Ít nhất 8 ký tự. Giáo viên có thể tự đổi sau khi đăng nhập.</small>
          </label>
          <fieldset className="acc-role">
            <legend>Vai trò</legend>
            <label className={role === 'teacher' ? 'on' : ''}><input type="radio" name="role" checked={role === 'teacher'} onChange={() => setRole('teacher')} />
              <Icon name="board" size={22} /><span><b>Giáo viên</b><small>Soạn và sửa bài của mình, xem bài của người khác.</small></span></label>
            <label className={role === 'admin' ? 'on' : ''}><input type="radio" name="role" checked={role === 'admin'} onChange={() => setRole('admin')} />
              <Icon name="key" size={22} /><span><b>Admin</b><small>Toàn quyền: sửa mọi bài, tạo và quản lý tài khoản.</small></span></label>
          </fieldset>
          {msg.text && <Msg text={msg.text} kind={msg.kind} />}
          <div className="row"><button className="btn" disabled={busy}><Icon name="userplus" size={18} />{busy ? 'Đang tạo…' : 'Tạo tài khoản'}</button></div>
        </form>
      )}
    </main>
  );
}
