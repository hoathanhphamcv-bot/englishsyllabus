'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { loadGame, saveSession, type LoadedGame } from '@/lib/gameData';
import { stageOf, type Grade, type Lesson, type LessonPlan } from '@/lib/types';
import { GameShell, SND } from '@/game/core';
import { TEMPLATES } from '@/game/registry';
import { CookGame } from '@/game/cook/CookGame';
import { GameBadge, Icon } from '@/components/Icon';
import { NotConfigured } from '@/components/ui';

const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/** Chế độ Dạy: chạy giáo án từng bước trên máy chiếu, đồng hồ đếm ngược theo phút của bước, mở trò chơi ngay trong bước */
export default function TeachPage() {
  const { pid } = useParams<{ pid: string }>();
  const { data, error } = useLoad(async () => {
    const plan = await must(sb.from('lesson_plans').select('*').eq('id', pid).maybeSingle()) as LessonPlan | null;
    if (!plan) return null;
    const lesson = await must(sb.from('lessons').select('*').eq('id', plan.lesson_id).maybeSingle()) as Lesson | null;
    const grade = lesson?.grade_id ? await must(sb.from('grades').select('*').eq('id', lesson.grade_id).maybeSingle()) as Grade | null : null;
    // Tải sẵn mọi trò chơi của giáo án để mạng lớp học chậm vẫn mở ngay
    const ids = [...new Set(plan.steps.map(s => s.game_id).filter((x): x is string => !!x))];
    const games: Record<string, LoadedGame> = {};
    await Promise.all(ids.map(async gid => { try { games[gid] = await loadGame(gid); } catch { /* bỏ qua trò chơi lỗi */ } }));
    return { plan, lesson, grade, games };
  }, [pid]);

  const [i, setI] = useState(0);
  const [left, setLeft] = useState<number[]>([]);
  const [run, setRun] = useState(false);
  const [game, setGame] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [rang, setRang] = useState<boolean[]>([]);
  const last = useRef(0);
  const steps = data?.plan.steps || [];

  useEffect(() => { if (data) { setLeft(data.plan.steps.map(s => (Number(s.minutes) || 0) * 60)); setRang(data.plan.steps.map(() => false)); } }, [data]);
  useEffect(() => {
    if (!run) return; last.current = Date.now();
    const t = setInterval(() => {
      const now = Date.now(), d = (now - last.current) / 1000; last.current = now;
      setLeft(l => l.map((v, j) => (j === i ? v - d : v)));
    }, 250);
    return () => clearInterval(t);
  }, [run, i]);
  useEffect(() => {
    if (left[i] !== undefined && left[i] <= 0 && !rang[i] && run) { setRang(r => r.map((v, j) => (j === i ? true : v))); try { SND.ok(); } catch { /* âm thanh bị chặn */ } }
  }, [left, i, rang, run]);

  const go = (n: number) => { if (n < 0 || n >= steps.length) return; setI(n); setRun(false); setDone(false); };
  const next = () => (i + 1 < steps.length ? go(i + 1) : (setRun(false), setDone(true)));
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (game || (e.target as HTMLElement)?.closest('input,textarea,select')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
      else if (e.key === ' ') { e.preventDefault(); setRun(r => !r); }
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  });
  const fs = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); };

  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (error) return <main className="wrap page"><p className="empty">{error}</p></main>;
  if (data === null) return <main className="wrap page"><p className="empty">Không tìm thấy giáo án này. <Link href="/">Về trang chủ</Link></p></main>;
  if (!data) return <main className="teach"><p className="muted" style={{ padding: 40 }}>Đang chuẩn bị tiết học…</p></main>;
  const { plan, lesson, grade, games } = data;
  const back = lesson ? `/b/${lesson.id}` : '/';

  // Đang mở trò chơi trong một bước
  if (game && games[game]) {
    const g = games[game]; const def = TEMPLATES[g.key];
    if (g.settings?.url) return <div className="html-game"><div className="hg-bar"><button onClick={() => setGame(null)}>← Về giáo án</button><button onClick={fs}>⛶ Toàn màn hình</button></div><iframe src={g.settings.url} title={g.title} allow="fullscreen; autoplay" allowFullScreen /></div>;
    if (g.key === 'cook') return <CookGame title={g.title} subtitle={g.subtitle} items={g.items} back={back} backLabel="Về giáo án" onExit={() => setGame(null)}
      storeKey={'ck-' + (lesson?.id || '')} onSave={g.game ? (t, c, n) => { void saveSession(g.game!, t, c || plan.class_name || '', n); } : undefined} />;
    if (def) return <GameShell def={def} title={g.title} subtitle={g.subtitle} rules={g.rules} items={g.items} initial={g.settings} backHref={back}
      onExit={() => setGame(null)} backLabel="Về giáo án" onSave={g.game ? (t, c, n) => saveSession(g.game!, t, c || plan.class_name, n) : undefined} />;
  }

  const s = steps[i]; const st = s ? stageOf(s.stage) : null;
  const total = steps.reduce((a, x) => a + (Number(x.minutes) || 0), 0);
  const secs = left[i] ?? 0, full = (Number(s?.minutes) || 0) * 60;
  const pct = full ? Math.max(0, Math.min(1, secs / full)) : 0;
  const g = s?.game_id ? games[s.game_id] : null;

  return (
    <main className="teach" style={{ ['--gc' as string]: grade?.color }}>
      <header className="teach-top">
        <div>
          <Link className="g-back" href={back}>← Thoát chế độ dạy</Link>
          <h1>{plan.title}</h1>
          <p>{grade?.name}{lesson ? ` · Unit ${lesson.unit}: ${lesson.title}` : ''}{plan.class_name ? ` · Lớp ${plan.class_name}` : ''} · {total} phút</p>
        </div>
        <div className="row"><button className="g-tb" onClick={fs}>Toàn màn hình</button></div>
      </header>

      <nav className="teach-steps" aria-label="Các bước của tiết học">
        {steps.map((x, j) => { const sx = stageOf(x.stage); return (
          <button key={j} className={`st-${x.stage}` + (j === i && !done ? ' on' : '') + ((left[j] ?? 1) <= 0 || j < i || done ? ' past' : '')} onClick={() => go(j)} aria-current={j === i && !done ? 'step' : undefined}>
            <span className="n">{(left[j] ?? 1) <= 0 || j < i || done ? <Icon name="check" size={16} /> : j + 1}</span>
            <span><b>{sx.name}</b><small>{x.minutes} phút</small></span>
          </button>); })}
      </nav>

      {done ? (
        <section className="teach-card teach-end">
          <h2>Hết tiết rồi!</h2>
          <p>Đã đi qua {steps.length} bước trong {total} phút.</p>
          {plan.objectives?.length > 0 && <div className="stack" style={{ textAlign: 'left' }}><b>Mục tiêu của tiết</b><ul>{plan.objectives.map((o, k) => <li key={k}>{o}</li>)}</ul></div>}
          <div className="row" style={{ justifyContent: 'center' }}><button className="btn ghost" onClick={() => go(0)}>Dạy lại từ đầu</button><Link className="btn" href={back}>Về trang bài</Link></div>
        </section>
      ) : s && st && (
        <section className={`teach-card st-${s.stage}`}>
          <div className="teach-main">
            <div className="stack" style={{ gap: 14 }}>
              <span className="teach-stage"><span className="stage-dot">{i + 1}</span>{st.name} · {st.vi}</span>
              <p className="teach-activity">{s.activity || st.hint}</p>
              {s.note && <p className="teach-note"><Icon name="book" size={18} />{s.note}</p>}
              {i === 0 && plan.objectives?.length > 0 && <div className="teach-obj"><b>Mục tiêu tiết học</b><ul>{plan.objectives.map((o, k) => <li key={k}>{o}</li>)}</ul></div>}
              {g && !g.error && <div className="teach-game">
                <GameBadge tpl={g.key} />
                <div style={{ flex: 1 }}><b>{g.title}</b><small>{TEMPLATES[g.key]?.name} · {g.items.length} mục nội dung</small></div>
                <button className="btn gold" onClick={() => { setRun(false); setGame(s.game_id); }}><Icon name="play" size={18} />Mở trò chơi</button>
              </div>}
            </div>
            <div className={'teach-timer' + (secs <= 0 ? ' over' : secs <= 60 ? ' hot' : '')}>
              <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" className="track" /><circle cx="60" cy="60" r="52" className="bar" style={{ strokeDasharray: `${pct * 326.7} 326.7` }} /></svg>
              <div className="read"><b>{secs <= 0 ? 'Hết giờ' : mmss(secs)}</b><small>{secs <= 0 ? `quá ${mmss(-secs)}` : `của ${s.minutes} phút`}</small></div>
              <div className="row" style={{ justifyContent: 'center' }}>
                <button className="btn" onClick={() => setRun(r => !r)}><Icon name={run ? 'pause' : 'play'} size={18} />{run ? 'Tạm dừng' : 'Bắt đầu'}</button>
                <button className="icon-btn" onClick={() => { setRun(false); setLeft(l => l.map((v, j) => (j === i ? full : v))); setRang(r => r.map((v, j) => (j === i ? false : v))); }} aria-label="Đặt lại đồng hồ"><Icon name="reset" size={18} /></button>
              </div>
            </div>
          </div>
          <div className="row between teach-nav">
            <button className="btn ghost" onClick={() => go(i - 1)} disabled={i === 0}><Icon name="prev" size={18} />Bước trước</button>
            <span className="muted small">Phím ← → để chuyển bước · phím cách để chạy/dừng đồng hồ</span>
            <button className="btn" onClick={next}>{i + 1 < steps.length ? <>Bước tiếp <Icon name="next" size={18} /></> : 'Kết thúc tiết'}</button>
          </div>
        </section>
      )}
    </main>
  );
}
