'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import type { Session } from '@supabase/supabase-js';
import { sb, configured } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import { NotConfigured } from './ui';
import { Icon } from './Icon';

/** Giáo viên tự đăng ký (chờ admin duyệt). Tắt: chỉ admin tạo tài khoản ở /soan/tao-tai-khoan */
const SELF_SIGNUP = false;

/** Tên đăng nhập không có @ (ví dụ "admin") được đổi thành email nội bộ admin@syllabus.local */
export const LOGIN_DOMAIN = 'syllabus.local';
export const toLoginEmail = (s: string) => { const v = s.trim().toLowerCase(); return v && !v.includes('@') ? `${v}@${LOGIN_DOMAIN}` : v; };
/** Hiện tên đăng nhập gọn: admin@syllabus.local → admin */
export const showLogin = (email?: string | null) => (email || '').replace('@' + LOGIN_DOMAIN, '');

/** Phiên đăng nhập hiện tại; undefined = đang kiểm tra */
export function useSession() {
  const [s, setS] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    if (!configured) { setS(null); return; }
    sb.auth.getSession().then(({ data }) => setS(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, session) => setS(session));
    return () => data.subscription.unsubscribe();
  }, []);
  return s;
}

/** Hồ sơ + quyền của người đang đăng nhập (dùng trong khu soạn bài và trang bài) */
export type Me = { profile: Profile; isAdmin: boolean; canEdit: (owner?: string | null) => boolean; reload: () => void };
const MeCtx = createContext<Me | null>(null);
export const useMe = () => useContext(MeCtx);

/** Đọc hồ sơ của người đang đăng nhập. Nếu CSDL chưa có bảng profiles (chưa chạy 012) thì coi là admin như trước. */
export function useProfile(session: Session | null | undefined) {
  const [p, setP] = useState<Profile | null | undefined>(undefined);
  const [n, setN] = useState(0);
  const uid = session?.user.id;
  useEffect(() => {
    if (session === undefined) return;
    if (!session) { setP(null); return; }
    let alive = true;
    sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle().then(({ data, error }) => {
      if (!alive) return;
      if (error && /profiles|schema cache|relation|does not exist/i.test(error.message)) {
        setP({ id: session.user.id, email: session.user.email || '', full_name: '', role: 'admin', status: 'active', created_at: '', legacy: true });
      } else setP((data as Profile) || null);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, session === undefined, n]);
  const reload = useCallback(() => setN(x => x + 1), []);
  return { profile: p, reload };
}

export function makeMe(profile: Profile, reload: () => void): Me {
  const isAdmin = profile.role === 'admin' && profile.status === 'active';
  return { profile, isAdmin, reload, canEdit: owner => isAdmin || (profile.status === 'active' && !!owner && owner === profile.id) };
}

/** Bọc phần có thể sửa (ví dụ trang bài): cung cấp quyền nếu đã đăng nhập, không chặn khách */
export function MeProvider({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const { profile, reload } = useProfile(session);
  const me = profile && profile.status === 'active' ? makeMe(profile, reload) : null;
  return <MeCtx.Provider value={me}>{children}</MeCtx.Provider>;
}

const EMAIL_KEY = 'gv-email';

/** Đổi thông báo lỗi tiếng Anh của Supabase sang lời dễ hiểu */
function viError(m: string) {
  const s = m.toLowerCase();
  if (s.includes('invalid login')) return 'Sai email hoặc mật khẩu. Thầy/cô kiểm tra lại giúp nhé.';
  if (s.includes('not confirmed')) return 'Email chưa được xác nhận. Thầy/cô mở hộp thư và bấm link xác nhận trước khi đăng nhập.';
  if (s.includes('already registered') || s.includes('already been registered') || s.includes('user already')) return 'Email này đã có tài khoản. Thầy/cô chuyển sang Đăng nhập nhé.';
  if (s.includes('signups not allowed') || s.includes('signup is disabled')) return 'Trang đang tạm tắt đăng ký. Thầy/cô liên hệ admin để được tạo tài khoản.';
  if (s.includes('password') && (s.includes('6') || s.includes('short') || s.includes('weak'))) return 'Mật khẩu quá ngắn hoặc quá dễ đoán — dùng ít nhất 8 ký tự.';
  if (s.includes('invalid') && s.includes('email')) return 'Email không hợp lệ.';
  if (s.includes('rate limit') || s.includes('too many')) return 'Thử quá nhiều lần. Đợi một phút rồi thử lại.';
  if (s.includes('fetch') || s.includes('network')) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  return 'Không thành công: ' + m;
}

function LoginScreen() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const [caps, setCaps] = useState(false);

  useEffect(() => {
    try { const e = localStorage.getItem(EMAIL_KEY); if (e) setEmail(e); } catch { /* bỏ qua */ }
  }, []);

  const switchTo = (m: 'login' | 'register') => { setMode(m); setErr(''); setDone(''); setPw(''); setPw2(''); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const mail = mode === 'login' ? toLoginEmail(email) : email.trim().toLowerCase();
    if (mode === 'register') {
      if (name.trim().length < 2) { setErr('Thầy/cô nhập họ tên đầy đủ nhé.'); return; }
      if (pw.length < 8) { setErr('Mật khẩu cần ít nhất 8 ký tự.'); return; }
      if (pw !== pw2) { setErr('Hai lần nhập mật khẩu chưa khớp.'); return; }
    }
    setBusy(true); setErr('');
    if (mode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email: mail, password: pw });
      if (error) { setErr(viError(error.message)); setBusy(false); return; }
      try { if (remember) localStorage.setItem(EMAIL_KEY, showLogin(mail)); else localStorage.removeItem(EMAIL_KEY); } catch { /* bỏ qua */ }
      return;
    }
    const { data, error } = await sb.auth.signUp({ email: mail, password: pw, options: { data: { full_name: name.trim() } } });
    setBusy(false);
    if (error) { setErr(viError(error.message)); return; }
    try { localStorage.setItem(EMAIL_KEY, mail); } catch { /* bỏ qua */ }
    // Supabase trả về user giả (không có identities) khi email đã đăng ký
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) { setErr(viError('already registered')); return; }
    if (!data.session) setDone('Đã gửi đăng ký! Thầy/cô mở email để bấm link xác nhận, sau đó chờ admin duyệt tài khoản.');
  }

  const reg = mode === 'register';
  return (
    <main className="login">
      <div className="login-card">
        <section className="login-side">
          <span className="login-logo"><i /></span>
          <h2>Khu soạn bài</h2>
          <p>Dành riêng cho giáo viên. Học sinh không cần đăng nhập để chơi.</p>
          <ul>
            <li><Icon name="book" size={18} /> Soạn từ vựng và câu hỏi A–D</li>
            <li><Icon name="plan" size={18} /> Giáo án 45 phút, dạy theo từng bước</li>
            <li><Icon name="print" size={18} /> In phiếu, thẻ từ; chia sẻ QR tự luyện</li>
          </ul>
        </section>

        <form className="login-form" onSubmit={submit} noValidate={false}>
          {SELF_SIGNUP && <div className="login-tabs" role="tablist" aria-label="Đăng nhập hoặc đăng ký">
            <button type="button" role="tab" aria-selected={!reg} className={!reg ? 'on' : ''} onClick={() => switchTo('login')}>Đăng nhập</button>
            <button type="button" role="tab" aria-selected={reg} className={reg ? 'on' : ''} onClick={() => switchTo('register')}>Đăng ký giáo viên</button>
          </div>}
          <div>
            <h1>{reg ? 'Tạo tài khoản' : 'Chào thầy/cô!'}</h1>
            <p className="muted">{reg ? 'Sau khi đăng ký, admin sẽ duyệt rồi thầy/cô mới vào được khu soạn bài.' : 'Đăng nhập để vào khu soạn bài.'}</p>
          </div>

          {done ? <p className="login-ok" role="status">{done}</p> : <>
            {reg && <label className="f">Họ và tên
              <span className="in-ico">
                <Icon name="user" size={18} />
                <input className="in" autoComplete="name" required maxLength={80} placeholder="Nguyễn Văn A" value={name}
                  onChange={e => { setName(e.target.value); setErr(''); }} />
              </span>
            </label>}

            <label className="f">{reg ? 'Email' : 'Email hoặc tên đăng nhập'}
              <span className="in-ico">
                <Icon name={reg ? 'mail' : 'user'} size={18} />
                <input className="in" type={reg ? 'email' : 'text'} autoComplete={reg ? 'email' : 'username'} inputMode={reg ? 'email' : 'text'} required autoFocus={!email && !reg}
                  autoCapitalize="none" spellCheck={false} placeholder={reg ? 'ten@truong.edu.vn' : 'ten@truong.edu.vn hoặc admin'} value={email} onChange={e => { setEmail(e.target.value); setErr(''); }} />
              </span>
            </label>

            <label className="f">Mật khẩu
              <span className="in-ico">
                <Icon name="lock" size={18} />
                <input className="in" type={show ? 'text' : 'password'} autoComplete={reg ? 'new-password' : 'current-password'} required autoFocus={!!email && !reg}
                  placeholder={reg ? 'Ít nhất 8 ký tự' : 'Nhập mật khẩu'} value={pw}
                  onChange={e => { setPw(e.target.value); setErr(''); }}
                  onKeyUp={e => setCaps(e.getModifierState?.('CapsLock') ?? false)} />
                <button type="button" className="eye" onClick={() => setShow(v => !v)}
                  aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={show}>
                  <Icon name={show ? 'eyeoff' : 'eye'} size={18} />
                </button>
              </span>
            </label>
            {reg && <label className="f">Nhập lại mật khẩu
              <span className="in-ico">
                <Icon name="lock" size={18} />
                <input className="in" type={show ? 'text' : 'password'} autoComplete="new-password" required value={pw2}
                  onChange={e => { setPw2(e.target.value); setErr(''); }} />
              </span>
            </label>}
            {caps && <p className="login-hint">Đang bật Caps Lock.</p>}

            {!reg && <label className="login-remember">
              <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
              Nhớ tài khoản trên máy này
            </label>}

            {err && <p className="login-err" role="alert">{err}</p>}

            <button className="btn login-btn" type="submit" disabled={busy || !email.trim() || !pw || (reg && (!name.trim() || !pw2))}>
              {busy ? <><span className="spin" aria-hidden="true" /> {reg ? 'Đang đăng ký…' : 'Đang đăng nhập…'}</> : reg ? 'Đăng ký' : 'Đăng nhập'}
            </button>
          </>}

          <p className="login-foot small muted">
            {reg ? <>Đã có tài khoản? <button type="button" className="linkish" onClick={() => switchTo('login')}>Đăng nhập</button></>
              : SELF_SIGNUP ? <>Chưa có tài khoản? <button type="button" className="linkish" onClick={() => switchTo('register')}>Đăng ký giáo viên</button> · Quên mật khẩu? Nhờ admin hỗ trợ.</>
              : <>Chưa có tài khoản hoặc quên mật khẩu? Liên hệ admin để được cấp tài khoản.</>}
          </p>
          <Link className="login-back small" href="/"><Icon name="home" size={16} /> Về trang chủ, chơi không cần đăng nhập</Link>
        </form>
      </div>
    </main>
  );
}

/** Màn chờ duyệt / bị khóa */
function Waiting({ profile, reload }: { profile: Profile; reload: () => void }) {
  const locked = profile.status === 'locked';
  return (
    <main className="login">
      <div className="card stack wait-card">
        <span className={'wait-ico' + (locked ? ' bad' : '')}><Icon name={locked ? 'lock' : 'clock'} size={34} /></span>
        <h1 style={{ margin: 0 }}>{locked ? 'Tài khoản đã bị khóa' : 'Đang chờ admin duyệt'}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {locked ? 'Tài khoản này tạm thời không vào được khu soạn bài. Thầy/cô liên hệ admin của trung tâm nhé.'
            : 'Đăng ký thành công! Admin sẽ duyệt tài khoản; sau đó thầy/cô bấm “Kiểm tra lại” để vào khu soạn bài.'}
        </p>
        <p className="wait-who"><Icon name="user" size={16} /><b>{profile.full_name || 'Giáo viên'}</b> · {showLogin(profile.email)}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          {!locked && <button className="btn" onClick={reload}><Icon name="reset" size={16} />Kiểm tra lại</button>}
          <button className="btn ghost" onClick={() => sb.auth.signOut()}><Icon name="logout" size={16} />Đăng xuất</button>
          <Link className="btn ghost" href="/"><Icon name="home" size={16} />Trang chủ</Link>
        </div>
      </div>
    </main>
  );
}

/** Bọc khu soạn bài: chưa đăng nhập → đăng nhập/đăng ký; chờ duyệt/bị khóa → báo; đang hoạt động → vào */
export function RequireTeacher({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const { profile, reload } = useProfile(session);
  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (session === undefined || (session && profile === undefined)) return (
    <main className="login"><p className="muted row"><span className="spin dark" aria-hidden="true" /> Đang kiểm tra đăng nhập…</p></main>
  );
  if (!session) return <LoginScreen />;
  if (!profile) return (
    <main className="login"><div className="card stack wait-card">
      <h1 style={{ margin: 0 }}>Chưa có hồ sơ tài khoản</h1>
      <p className="muted" style={{ margin: 0 }}>Tài khoản đăng nhập được nhưng chưa có hồ sơ giáo viên. Thầy/cô liên hệ admin.</p>
      <button className="btn ghost" onClick={() => sb.auth.signOut()}><Icon name="logout" size={16} />Đăng xuất</button>
    </div></main>
  );
  if (profile.status !== 'active') return <Waiting profile={profile} reload={reload} />;
  const me = makeMe(profile, reload);
  const label = profile.full_name || showLogin(profile.email || session.user.email);
  return (
    <MeCtx.Provider value={me}>
      <div className="wrap" style={{ paddingTop: 12 }}>
        <div className="userbar">
          <span className="avatar" aria-hidden="true">{(label[0] || 'G').toUpperCase()}</span>
          <span className="small"><span className={'chip ' + (me.isAdmin ? 'role-admin' : '')}>{me.isAdmin ? 'Admin' : 'Giáo viên'}</span> {label}</span>
          <button className="btn ghost small" onClick={() => sb.auth.signOut()}><Icon name="logout" size={16} /> Đăng xuất</button>
        </div>
      </div>
      {children}
    </MeCtx.Provider>
  );
}

/** Tên ngắn của người tạo (chip “Của …”) */
export function OwnerChip({ owner, names }: { owner?: string | null; names: Record<string, string> }) {
  const me = useMe();
  if (!owner) return null;
  const mine = me?.profile.id === owner;
  return <span className={'chip owner' + (mine ? ' mine' : '')} title="Người tạo">{mine ? 'Của tôi' : names[owner] || 'Giáo viên khác'}</span>;
}

/** Tên hiển thị của mọi giáo viên (chỉ đọc được khi đã đăng nhập và đang hoạt động) */
export async function loadNames(): Promise<Record<string, string>> {
  const { data } = await sb.from('profiles').select('id,full_name,email');
  const out: Record<string, string> = {};
  (data || []).forEach((p: { id: string; full_name: string; email: string }) => { out[p.id] = p.full_name || p.email.split('@')[0] || 'Giáo viên'; });
  return out;
}
