'use client';
import { PageHead } from '@/components/PageHead';
import { useState } from 'react';
import { sb } from '@/lib/supabase';
import { Icon } from '@/components/Icon';
import { Msg } from '@/components/ui';

/** Người đang đăng nhập tự đổi mật khẩu của mình */
export default function ChangePassword() {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind?: 'ok' | 'err' }>({ text: '' });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) { setMsg({ text: 'Mật khẩu cần ít nhất 8 ký tự.', kind: 'err' }); return; }
    if (pw !== pw2) { setMsg({ text: 'Hai lần nhập chưa khớp nhau.', kind: 'err' }); return; }
    setBusy(true);
    const { error } = await sb.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setMsg({ text: /different|same/i.test(error.message) ? 'Mật khẩu mới phải khác mật khẩu cũ.' : error.message, kind: 'err' });
    else { setMsg({ text: 'Đã đổi mật khẩu. Lần sau đăng nhập bằng mật khẩu mới.', kind: 'ok' }); setPw(''); setPw2(''); }
  };
  return (
    <main className="wrap page stack" style={{ gap: 20 }}>
      <PageHead crumbs={[{ label: 'Tài khoản' }, { label: 'Đổi mật khẩu' }]} title="Đổi mật khẩu" icon="key" />
      <form className="card acc-form" onSubmit={submit}>
        <label className="f">Mật khẩu mới
          <input className="in" type={show ? 'text' : 'password'} value={pw} onChange={e => setPw(e.target.value)} minLength={8} required autoComplete="new-password" />
        </label>
        <label className="f">Nhập lại mật khẩu mới
          <input className="in" type={show ? 'text' : 'password'} value={pw2} onChange={e => setPw2(e.target.value)} minLength={8} required autoComplete="new-password" />
        </label>
        <label className="row small"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} />Hiện mật khẩu</label>
        {msg.text && <Msg text={msg.text} kind={msg.kind} />}
        <div className="row"><button className="btn" disabled={busy}><Icon name="key" size={18} />{busy ? 'Đang lưu…' : 'Đổi mật khẩu'}</button></div>
      </form>
    </main>
  );
}
