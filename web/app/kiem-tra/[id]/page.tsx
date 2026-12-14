'use client';
import { ClassInput } from '@/components/ClassInput';
import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { LETTERS } from '@/lib/util';
import {
  KIND_LABEL, clock, countAsked, countItems, duration, fixPlan, isRight, joinWords, keyOf, loadBoard, makePlan, saveAttempt, settingsOf, startAttempt,
  type AnswerRow, type BoardRow, type Plan, type Test, type TestMode, type TestSection,
} from '@/lib/kiemtra';
import { Loading, Msg, NotConfigured } from '@/components/ui';
import { Icon } from '@/components/Icon';

/** Tiến độ một lượt làm, lưu trong sessionStorage để lỡ tải lại trang không mất bài */
type Run = {
  token: string; name: string; classroom: string; started: number; ended?: number;
  sec: number; idx: number; drafts: Record<string, string>; first: Record<string, boolean>;
  solved: string[]; taps: Record<string, number[]>; retry: Record<string, boolean>; done: boolean;
  plan?: Plan; mode?: TestMode; deadline?: number; timeout?: boolean;
};
/** Câu đã có câu trả lời (chế độ thi): sắp xếp từ thì phải dùng hết thẻ */
function answered(s: TestSection, i: number, k: string, r: Run) {
  if (s.kind === 'order') { const n = (s.items[i].words || []).length; return n > 0 && (r.taps[k] || []).length === n; }
  return !!(r.drafts[k] || '').trim();
}
const PROFILE = 'kt-profile';

export default function TestPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useLoad(async () => (await must(sb.from('tests').select('*').eq('id', id).maybeSingle())) as Test | null, [id]);
  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (data === null) return <main className="wrap page"><Loading /></main>;
  if (!data || !data.is_open) return (
    <main className="wrap page kt-page"><div className="card stack" style={{ maxWidth: 560 }}>
      <h2 style={{ margin: 0 }}>Bài kiểm tra chưa mở</h2>
      <p className="muted" style={{ margin: 0 }}>Bài này không có hoặc thầy cô đã đóng. Em hỏi lại thầy cô đường link nhé.</p>
      <div className="row"><Link className="btn ghost" href="/"><Icon name="home" size={16} />Về trang chủ</Link><Link className="btn ghost" href="/kiem-tra">Xem các bài kiểm tra</Link></div>
    </div></main>
  );
  return <Runner test={data} />;
}

function Runner({ test }: { test: Test }) {
  const store = `kt-run-${test.id}`;
  const st = settingsOf(test);
  const [run, setRun] = useState<Run | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [ready, setReady] = useState(false);
  const [intro, setIntro] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // khôi phục bài đang làm dở
  useEffect(() => {
    try { const r = JSON.parse(sessionStorage.getItem(store) || 'null'); if (r?.token) setRun(r); } catch { /* bỏ qua */ }
    setReady(true);
  }, [store]);
  useEffect(() => { if (run) try { sessionStorage.setItem(store, JSON.stringify(run)); } catch { /* bỏ qua */ } }, [run, store]);
  // đồng hồ đếm ngược
  const deadline = run && !run.done ? run.deadline : undefined;
  useEffect(() => {
    if (!deadline) return;
    setNow(Date.now());
    const h = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(h);
  }, [deadline]);

  const plan = fixPlan(test, run?.plan);
  const total = plan.order.reduce((n, o) => n + o.length, 0);
  const mode: TestMode = run?.mode || st.mode;

  const beep = (good: boolean) => {
    if (muted) return;
    try {
      const W = window as unknown as { AudioContext: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      audio.current ||= new (W.AudioContext || W.webkitAudioContext!)();
      const a = audio.current; a.resume();
      (good ? [523, 659, 784] : [330, 247]).forEach((f, i) => {
        const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.12;
        o.frequency.value = f; o.connect(g); g.connect(a.destination);
        g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.start(t); o.stop(t + 0.19);
      });
    } catch { /* trình duyệt không hỗ trợ âm thanh */ }
  };

  const answerRows = (r: Run): AnswerRow[] => plan.order.flatMap((list, si) => list.map(i => {
    const s = test.sections[si], it = s.items[i], k = keyOf(si, i);
    if (mode === 'thi') {
      // chế độ thi: chấm câu trả lời hiện tại, không có làm lại
      const has = answered(s, i, k, r), right = has && isRight(s.kind, it, r.drafts[k] || '');
      return { k, cue: it.cue, expect: it.answers[0] || '', value: has ? r.drafts[k] || '' : '', first: has ? right : null, ok: right };
    }
    const row: AnswerRow = { k, cue: it.cue, expect: it.answers[0] || '', value: r.drafts[k] || '', first: k in r.first ? r.first[k] : null, ok: r.solved.includes(k) };
    if (r.drafts[k + '#first']) row.miss = r.drafts[k + '#first'];
    return row;
  }));
  const scoreOf = (r: Run) => answerRows(r).filter(x => x.first === true).length;
  /** gửi tiến độ lên máy chủ (để thầy cô xem học sinh đang làm tới đâu); lỗi mạng thì bỏ qua */
  const sync = (r: Run) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { saveAttempt(r.token, answerRows(r), scoreOf(r), total, false).catch(() => {}); }, 900);
  };

  const finish = async (r: Run, timeout = false) => {
    if (timer.current) clearTimeout(timer.current);
    await saveAttempt(r.token, answerRows(r), scoreOf(r), total, true);
    setRun({ ...r, done: true, ended: Date.now(), timeout });
  };

  if (!ready) return <main className="wrap page"><Loading /></main>;
  if (!run) return <Entry test={test} onStart={r => { setRun(r); setIntro(0); }} />;
  const left = run.deadline && !run.done ? run.deadline - now : null;

  const restart = () => {
    if (!run.done && !confirm('Làm lại từ đầu? Bài đang làm sẽ bị bỏ.')) return;
    try { sessionStorage.removeItem(store); } catch { /* bỏ qua */ }
    setRun(null); setIntro(null);
  };

  return (
    <main className="kt-page">
      <header className="kt-top wrap">
        <div className="row">
          <Link href="/" className="btn ghost small kt-home" title="Về trang chủ (bài đang làm vẫn được giữ)"><Icon name="home" size={15} />Trang chủ</Link>
          <div className="kt-brand"><span aria-hidden="true">✦</span>Kiểm tra<small>{test.subtitle || test.title}</small></div>
        </div>
        <div className="row">
          {left !== null && <span className={'chip kt-timer' + (left <= 60000 ? ' hurry' : '')} role="timer" title="Thời gian còn lại"><Icon name="clock" size={14} />{clock(left)}</span>}
          <span className="chip kt-who"><Icon name="user" size={14} />{run.name} · {run.classroom}</span>
          <button className="btn ghost small" onClick={() => setMuted(m => !m)} aria-pressed={!muted}>{muted ? '🔇 Âm thanh tắt' : '🔊 Âm thanh bật'}</button>
          {!run.done && <button className="btn ghost small" onClick={restart}><Icon name="reset" size={15} />Làm lại từ đầu</button>}
        </div>
      </header>
      <div className="wrap">
        {run.done
          ? <Result test={test} run={run} total={total} score={scoreOf(run)} rows={mode === 'thi' && st.review ? answerRows(run) : null} onRestart={restart} />
          : left !== null && left <= 0
            ? <TimeUp send={() => finish(run, true)} />
            : <Work test={test} run={run} plan={plan} mode={mode} total={total} intro={intro} setIntro={setIntro} beep={beep}
                update={(r, push) => { setRun(r); if (push) sync(r); }} finish={r => finish(r)} />}
      </div>
    </main>
  );
}

function Entry({ test, onStart }: { test: Test; onStart: (r: Run) => void }) {
  const st = settingsOf(test);
  const total = countAsked(test), bank = countItems(test);
  const [name, setName] = useState('');
  const [cls, setCls] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const list = st.classes; // có danh sách lớp: học sinh chọn, không tự gõ
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PROFILE) || 'null'); if (!p) return;
      setName(p.name || '');
      const c = String(p.classroom || '');
      setCls(list.length ? list.find(x => x.toLowerCase() === c.trim().toLowerCase()) || '' : c);
    } catch { /* bỏ qua */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim(), c = cls.trim();
    if (!n || !c) { setErr(list.length ? 'Em điền tên và chọn lớp nhé.' : 'Em điền tên và lớp nhé.'); return; }
    if (list.length && !list.includes(c)) { setErr('Em chọn lớp trong danh sách nhé.'); return; }
    setBusy(true); setErr('');
    try {
      const token = await startAttempt(test.id, n, c);
      try { localStorage.setItem(PROFILE, JSON.stringify({ name: n, classroom: c })); } catch { /* bỏ qua */ }
      const started = Date.now();
      onStart({
        token, name: n, classroom: c, started, sec: 0, idx: 0, drafts: {}, first: {}, solved: [], taps: {}, retry: {}, done: false,
        plan: makePlan(test), mode: st.mode, deadline: st.minutes ? started + st.minutes * 60000 : undefined,
      });
    } catch (x) { setErr(/đóng|tên|lớp/.test(String((x as Error).message)) ? String((x as Error).message) : 'Không kết nối được máy chủ. Em thử lại nhé.'); }
    setBusy(false);
  };
  return (
    <main className="wrap kt-page">
      <nav className="kt-top kt-entry-top" aria-label="Điều hướng">
        <Link href="/" className="btn ghost small kt-home"><Icon name="prev" size={15} />Về trang chủ</Link>
        <Link href="/kiem-tra" className="btn ghost small"><Icon name="book" size={15} />Các bài kiểm tra khác</Link>
      </nav>
      <section className="kt-banner">
        <div className="kt-banner-text">
          {test.subtitle && <p className="eyebrow">{test.subtitle}</p>}
          <h1>{test.title}</h1>
          {test.intro && <p className="kt-intro">{test.intro}</p>}
          <ul className="kt-facts">
            <li><Icon name="book" size={15} />{test.sections.length} phần</li>
            <li><Icon name="check" size={15} />{total} câu{total < bank ? ' (rút ngẫu nhiên)' : ''}</li>
            <li><Icon name="clock" size={15} />{st.minutes ? `${st.minutes} phút` : 'Không giới hạn thời gian'}</li>
            <li><Icon name={st.mode === 'thi' ? 'exam' : 'reset'} size={15} />{st.mode === 'thi' ? 'Chế độ thi' : 'Luyện tập'}</li>
          </ul>
          <p className="kt-rules">
            {st.mode === 'thi'
              ? 'Mỗi câu em trả lời một lần, có thể quay lại sửa trước khi nộp. Điểm hiện sau khi nộp bài.'
              : 'Làm sai thì em sửa lại cho đến khi đúng. Điểm tính theo số câu đúng ngay lần đầu.'}
            {st.minutes ? ' Hết giờ, bài sẽ tự nộp.' : ''}
          </p>
          <form className="kt-entry" onSubmit={go}>
            <label className="f">Name (Tên)<input className="in" value={name} onChange={e => setName(e.target.value)} maxLength={60} autoComplete="off" required /></label>
            <label className="f">Class (Lớp){list.length
              ? <select className="in" value={cls} onChange={e => setCls(e.target.value)} required>
                  <option value="">— Chọn lớp của em —</option>
                  {list.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              : <ClassInput className="in" value={cls} onChange={e => setCls(e.target.value)} maxLength={40} required />}</label>
            <button className="btn kt-go" disabled={busy}><Icon name="play" size={18} />{busy ? 'Đang vào…' : 'Bắt đầu làm bài'}</button>
            {test.show_board && <small className="muted">Tên, lớp, điểm và thời gian hoàn thành sẽ hiện trên bảng xếp hạng.</small>}
            {err && <p className="msg err" role="status">{err}</p>}
          </form>
        </div>
        {test.cover_url && <img className="kt-cover" src={test.cover_url} alt="" />}
      </section>
    </main>
  );
}

function Work({ test, run, plan, mode, total, intro, setIntro, beep, update, finish }: {
  test: Test; run: Run; plan: Plan; mode: TestMode; total: number; intro: number | null; setIntro: (n: number | null) => void; beep: (good: boolean) => void;
  update: (r: Run, push?: boolean) => void; finish: (r: Run) => Promise<void>;
}) {
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState('');
  const cardRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const exam = mode === 'thi';
  const S = test.sections;
  const L = (si: number) => plan.order[si] || [];
  const solved = new Set(run.solved);
  const doneK = (si: number, i: number) => (exam ? answered(S[si], i, keyOf(si, i), run) : solved.has(keyOf(si, i)));
  const secDone = (si: number) => L(si).every(i => doneK(si, i));
  const canOpen = (si: number) => exam || S.slice(0, si).every((_, j) => secDone(j));
  const doneCount = plan.order.reduce((n, o, si) => n + o.filter(i => doneK(si, i)).length, 0);
  const go = (sec: number, idx: number) => { update({ ...run, sec, idx }); setIntro(null); };

  useEffect(() => { cardRef.current?.focus({ preventScroll: true }); }, [run.sec, run.idx, intro]);

  const submit = async () => {
    const rest = total - doneCount;
    if (exam && rest > 0 && !confirm(`Em còn ${rest} câu chưa làm. Vẫn nộp bài?`)) return;
    setSending(true); setSendErr('');
    try { await finish(run); } catch { setSendErr('Chưa nộp được bài — kiểm tra mạng rồi bấm Nộp bài lại nhé.'); }
    setSending(false);
  };

  const nav = (
    <aside className="kt-side">
      <h2>Các phần</h2>
      <nav>
        {S.map((s, si) => {
          const done = secDone(si);
          return (
            <Fragment key={si}>
              <button className={si === run.sec ? 'on' : ''} disabled={!canOpen(si)} onClick={() => (si === run.sec ? go(si, 0) : setIntro(si))}>
                <span className={'kt-num' + (done ? ' done' : '')}>{done ? '✓' : si + 1}</span>
                <span className="kt-sname">{s.name}<small>{L(si).length} câu</small></span>
                {!canOpen(si) && <Icon name="lock" size={15} />}
              </button>
              {exam && si === run.sec && intro === null && (
                <div className="kt-dots" aria-label={`Các câu phần ${si + 1}`}>
                  {L(si).map((i, p) => (
                    <button key={p} className={(p === run.idx ? 'on' : '') + (doneK(si, i) ? ' done' : '')} onClick={() => go(si, p)}
                      aria-label={`Câu ${p + 1}${doneK(si, i) ? ', đã làm' : ''}`} aria-current={p === run.idx ? 'step' : undefined}>{p + 1}</button>
                  ))}
                </div>
              )}
            </Fragment>
          );
        })}
      </nav>
      <div className="kt-prog">
        <b>{doneCount} / {total} {exam ? 'câu đã làm' : 'câu đúng'}</b>
        <progress max={total} value={doneCount} />
        {exam && <button className="btn kt-submit" onClick={submit} disabled={sending}><Icon name="check" size={16} />{sending ? 'Đang nộp…' : 'Nộp bài'}</button>}
      </div>
    </aside>
  );

  if (intro !== null) {
    const s = S[intro];
    return (
      <div className="kt-layout">{nav}
        <article className="kt-card kt-interlude" tabIndex={-1} ref={cardRef}>
          <span className="kt-tag">Phần {intro + 1} · {KIND_LABEL[s.kind]} · {L(intro).length} câu</span>
          <h2>{s.title}</h2>
          {s.guide && <p className="kt-guide">{s.guide}</p>}
          {s.example && <div className="kt-example"><b>Example</b>{s.example}</div>}
          <button className="btn kt-go" onClick={() => go(intro, 0)}>Vào phần {intro + 1}<Icon name="next" size={18} /></button>
        </article>
      </div>
    );
  }

  const sec = S[run.sec], list = L(run.sec), oi = list[run.idx] ?? list[0], item = sec.items[oi], k = keyOf(run.sec, oi);
  if (!item) return <div className="kt-layout">{nav}<article className="kt-card"><p className="muted">Phần này chưa có câu hỏi.</p></article></div>;
  const value = run.drafts[k] || '';
  const ok = !exam && solved.has(k);
  const has = answered(sec, oi, k, run);
  const wrong = !exam && !ok && (sec.kind === 'order' ? !!run.retry[k] : value !== '' && run.drafts[k + '#bad'] === value);
  const last = run.sec === S.length - 1 && run.idx === list.length - 1;
  const taps = run.taps[k] || [];
  const words = item.words || [];
  const base = (item.options || []).filter(Boolean), perm = plan.opts[k];
  const options = perm && perm.length === base.length ? perm.map(j => base[j]) : base;
  const locked = ok || (!exam && !!run.retry[k]);

  const check = (v = value, extra: Partial<Run> = {}) => {
    if (ok) return;
    const right = isRight(sec.kind, item, v);
    const next: Run = { ...run, ...extra, drafts: { ...run.drafts, ...extra.drafts, [k]: v } };
    if (!(k in next.first)) { next.first = { ...next.first, [k]: right }; if (!right) next.drafts[k + '#first'] = v; }
    if (right) next.solved = [...run.solved, k];
    else if (sec.kind === 'order') next.retry = { ...run.retry, [k]: true };
    else next.drafts[k + '#bad'] = v;
    beep(right); update(next, true);
    if (!right && sec.kind === 'write') setTimeout(() => inputRef.current?.select(), 0);
  };
  const forward = () => {
    if (run.idx + 1 < list.length) return go(run.sec, run.idx + 1);
    if (run.sec + 1 < S.length) return setIntro(run.sec + 1);
  };
  const next = async () => {
    if (exam) return last ? submit() : forward();
    if (!ok) return;
    if (!last) return forward();
    if (doneCount !== total) {
      for (let si = 0; si < S.length; si++) { const p = L(si).findIndex(i => !solved.has(keyOf(si, i))); if (p >= 0) return go(si, p); }
    }
    submit();
  };
  const prev = () => (run.idx ? go(run.sec, run.idx - 1) : run.sec ? go(run.sec - 1, L(run.sec - 1).length - 1) : undefined);
  const setTaps = (t: number[]) => update({ ...run, taps: { ...run.taps, [k]: t }, drafts: { ...run.drafts, [k]: joinWords(t.map(j => words[j])) } }, exam);
  const hint = sec.kind === 'order' ? 'Bấm “Ghép lại” để xếp câu từ đầu.' : sec.kind === 'choose' ? 'Em chọn lại đáp án đúng nhé.' : 'Em sửa lại rồi bấm Kiểm tra nhé.';

  return (
    <div className="kt-layout">{nav}
      <article className="kt-card" tabIndex={-1} ref={cardRef}>
        <div className="kt-upper"><span className="kt-tag">Phần {run.sec + 1} · {sec.name}</span><span className="kt-count">Câu {run.idx + 1} / {list.length}</span></div>
        <h2>{sec.title}</h2>
        {sec.guide && <p className="kt-guide">{sec.guide}</p>}
        {sec.example && <div className="kt-example"><b>Example</b>{sec.example}</div>}
        {(item.cue || item.image) && <div className="kt-cue">{item.image && <img src={item.image} alt={'Tranh minh họa: ' + item.cue} />}<strong>{item.cue}</strong></div>}

        <form onSubmit={e => {
          e.preventDefault();
          if (exam) { if (sec.kind !== 'choose') next(); return; }
          if (sec.kind === 'write') check(); else if (sec.kind === 'order' && taps.length === words.length && !run.retry[k]) check();
        }}>
          {sec.kind === 'write' && (
            <div className="kt-write">
              <label htmlFor="kt-ans">Your answer</label>
              <input id="kt-ans" ref={inputRef} className={'in' + (ok ? ' good' : wrong ? ' bad' : '')} value={value} disabled={ok}
                autoComplete="off" spellCheck={false} placeholder="Viết câu của em…" autoFocus
                onChange={e => update({ ...run, drafts: { ...run.drafts, [k]: e.target.value } }, exam)} />
            </div>
          )}
          {sec.kind === 'choose' && (
            <div className="kt-choices" role="group" aria-label="Chọn đáp án">
              {options.map((o, i) => {
                const picked = value === o;
                return (
                  <button type="button" key={i} disabled={ok} aria-pressed={picked}
                    className={picked ? (exam ? 'sel' : ok ? 'right' : 'retry') : ''}
                    onClick={() => (exam ? update({ ...run, drafts: { ...run.drafts, [k]: o } }, true) : check(o))}>
                    <span>{LETTERS[i]}</span>{o}
                  </button>
                );
              })}
            </div>
          )}
          {sec.kind === 'order' && (
            <div className="kt-order">
              <p className={'kt-assembled' + (ok ? ' good' : wrong ? ' bad' : '')} aria-live="polite">{ok ? value : taps.length ? joinWords(taps.map(i => words[i])) : 'Chạm vào từ đầu tiên…'}</p>
              <div className="kt-tiles">
                {words.map((w, i) => (
                  <button type="button" key={i} disabled={locked || taps.includes(i)} onClick={() => setTaps([...taps, i])}>{w}</button>
                ))}
              </div>
              {!ok && <div className="row">
                {!run.retry[k] && taps.length > 0 && <button type="button" className="btn ghost small" onClick={() => setTaps(taps.slice(0, -1))}>⌫ Bỏ từ cuối</button>}
                {(run.retry[k] || taps.length > 0) && <button type="button" className="btn ghost small" onClick={() => { const r = { ...run.retry }; delete r[k]; update({ ...run, retry: r, taps: { ...run.taps, [k]: [] }, drafts: { ...run.drafts, [k]: '' } }, exam); }}><Icon name="reset" size={14} />Ghép lại</button>}
              </div>}
            </div>
          )}

          <div className={'kt-feedback' + (ok ? ' good' : wrong ? ' bad' : exam && has ? ' saved' : '')} role="status">
            {exam
              ? (has ? '✓ Đã ghi câu trả lời — em có thể sửa trước khi nộp.' : '')
              : ok ? (run.first[k] ? '✓ Chính xác! Giỏi lắm!' : '✓ Đã trả lời đúng') : wrong ? <>Đáp án mẫu: <b>{item.answers[0]}</b> · {hint}</> : ''}
          </div>
          {sendErr && <p className="msg err">{sendErr}</p>}
          <div className="kt-bar">
            <button type="button" className="btn ghost" onClick={prev} disabled={!run.sec && !run.idx}><Icon name="prev" size={16} />Câu trước</button>
            {!exam && !ok && sec.kind !== 'choose' && <button type="submit" className="btn kt-check" disabled={sec.kind === 'order' ? taps.length !== words.length || !!run.retry[k] : !value.trim()}>Kiểm tra</button>}
            <button type="button" className={'btn' + (ok || (exam && (has || last)) ? '' : ' ghost')} onClick={next} disabled={(!exam && !ok) || sending}>
              {last ? (sending ? 'Đang nộp…' : 'Nộp bài') : run.idx === list.length - 1 ? 'Sang phần tiếp' : 'Câu tiếp'}<Icon name="next" size={16} />
            </button>
          </div>
        </form>
      </article>
    </div>
  );
}

/** Hết giờ: tự nộp bài, lỗi mạng thì cho bấm nộp lại */
function TimeUp({ send }: { send: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try { await send(); } catch { setErr('Chưa nộp được bài — kiểm tra mạng rồi bấm Nộp lại.'); }
    setBusy(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { go(); }, []);
  return (
    <section className="kt-card kt-result" role="alert">
      <span className="kt-tag">Hết giờ</span>
      <h2>⏰ Hết thời gian làm bài</h2>
      <p>{busy ? 'Đang nộp bài của em…' : err || 'Bài đã được nộp.'}</p>
      {err && <div className="kt-bar"><button className="btn" onClick={go} disabled={busy}><Icon name="reset" size={16} />Nộp lại</button></div>}
    </section>
  );
}

function Result({ test, run, total, score, rows, onRestart }: { test: Test; run: Run; total: number; score: number; rows: AnswerRow[] | null; onRestart: () => void }) {
  const [board, setBoard] = useState<BoardRow[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => { setErr(''); loadBoard(test.id, run.token).then(setBoard).catch(() => setErr('Không tải được bảng xếp hạng. Em bấm Cập nhật bảng để thử lại.')); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (test.show_board) load(); }, []);
  const mineAt = board ? board.findIndex(r => r.mine) : -1;
  const pct = total ? Math.round((score / total) * 100) : 0;
  return (
    <section className="kt-card kt-result">
      <span className="kt-tag">{run.timeout ? 'Hết giờ · đã tự nộp bài' : 'Đã nộp bài'}</span>
      <h2 className="kt-great">Great job, {run.name}!</h2>
      <div className="kt-score">
        <div className="kt-ring" style={{ ['--p' as string]: pct }}><b>{score}</b><small>/ {total}</small></div>
        <div>
          <p><b>{score}/{total}</b> câu {run.mode === 'thi' ? 'đúng' : 'đúng ngay lần đầu'} ({pct}%).</p>
          <p className="muted">Thời gian làm: {duration(((run.ended || Date.now()) - run.started) / 1000)}</p>
          {mineAt >= 0 && <p>Em đang xếp hạng <b>{mineAt + 1}</b> trên bảng.</p>}
        </div>
      </div>
      {rows && <>
        <h3>Xem lại bài làm</h3>
        <ol className="kt-review">
          {rows.map(r => (
            <li key={r.k} className={r.first ? 'good' : 'bad'}>
              <span className="kt-review-cue">{r.cue || 'Câu ' + r.k}</span>
              <span>Em: <b>{r.value || '—'}</b>{!r.first && <> · Đáp án: <b>{r.expect}</b></>}</span>
              <i aria-label={r.first ? 'Đúng' : 'Sai'}>{r.first ? '✓' : '✗'}</i>
            </li>
          ))}
        </ol>
      </>}
      {test.show_board && <>
        <h3>Bảng xếp hạng</h3>
        {err && <p className="msg err">{err}</p>}
        {!board ? <Loading /> : (
          <div className="kt-tablewrap">
            <table className="t kt-board">
              <thead><tr><th>Hạng</th><th>Name (Tên)</th><th>Class (Lớp)</th><th>Điểm</th><th>Thời gian</th></tr></thead>
              <tbody>
                {board.map((r, i) => (
                  <tr key={i} className={r.mine ? 'mine' : ''}>
                    <td>{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td><td>{r.name}</td><td>{r.classroom}</td>
                    <td>{r.score === null ? '—' : `${r.score}/${r.max_score}`}</td><td>{duration(r.seconds)}</td>
                  </tr>
                ))}
                {!board.length && <tr><td colSpan={5} className="muted">Chưa có ai trên bảng.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </>}
      <div className="kt-bar">
        {test.show_board && <button className="btn ghost" onClick={load}><Icon name="reset" size={16} />Cập nhật bảng</button>}
        <button className="btn" onClick={onRestart}><Icon name="play" size={16} />Làm lại từ đầu</button>
      </div>
    </section>
  );
}
