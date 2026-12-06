'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { fmtDate } from '@/lib/util';
import type { Game, Grade, Lesson, LessonPlan, Question, Session, Template, Vocab } from '@/lib/types';
import { Loading, Msg, NotConfigured, RulesDialog } from '@/components/ui';
import { makeMe, useProfile, useSession } from '@/components/Auth';
import { GameBadge, Icon } from '@/components/Icon';
import { ShareDialog } from '@/components/Share';
import { Practice, UnitBanner, VocabTable, type EditCtx } from '@/components/Worksheet';

export default function LessonPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const { profile, reload: reloadMe } = useProfile(session);
  const me = profile && profile.status === 'active' ? makeMe(profile, reloadMe) : null;
  const { data, error, reload } = useLoad(async () => {
    const lesson = await must(sb.from('lessons').select('*').eq('id', id).maybeSingle()) as Lesson | null;
    if (!lesson) return { missing: true as const };
    const [grade, games, templates, vocab, qcount, sessions, plans] = await Promise.all([
      lesson.grade_id ? must(sb.from('grades').select('*').eq('id', lesson.grade_id).maybeSingle()) : Promise.resolve(null),
      must(sb.from('games').select('*').eq('lesson_id', id).order('created_at')),
      must(sb.from('game_templates').select('*')),
      must(sb.from('vocab_items').select('*').eq('lesson_id', id).order('position').order('id')),
      must(sb.from('questions').select('*').eq('lesson_id', id).order('position')),
      must(sb.from('game_sessions').select('*').eq('lesson_id', id).order('played_at', { ascending: false }).limit(5)),
      sb.from('lesson_plans').select('*').eq('lesson_id', id).order('created_at').then(r => (r.error ? [] : r.data || [])),
    ]);
    return { missing: false as const, lesson, grade: grade as Grade | null, games: games as Game[], templates: templates as Template[], vocab: vocab as Vocab[], qs: qcount as Question[], sessions: sessions as Session[], plans: plans as LessonPlan[] };
  }, [id]);
  const [rules, setRules] = useState<Game | null>(null);
  const [share, setShare] = useState<Game | null>(null);
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState<{ t: string; k: 'ok' | 'err' } | null>(null);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), 3500); return () => clearTimeout(h); }, [toast]);
  useEffect(() => { if (!me) setEditing(false); }, [me]);

  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  if (data.missing) return <main className="wrap page"><p className="empty">Không tìm thấy bài học này. <Link href="/">Về trang chủ</Link></p></main>;
  const { lesson, grade, games, templates, vocab, qs, sessions, plans } = data;
  const ready = qs.filter(q => q.status !== 'draft');
  const nq = ready.filter(q => q.kind === 'mcq').length;
  const drafts = qs.length - ready.length;
  const tpl = (k: string) => templates.find(t => t.key === k);
  const toggleFav = async (g: Game) => { await sb.from('games').update({ is_favorite: !g.is_favorite }).eq('id', g.id); reload(); };
  const shown = games.filter(g => g.published || me);
  const canEditLesson = !!me && me.canEdit(lesson.owner_id);
  const edit: EditCtx | undefined = canEditLesson && editing ? { lessonId: lesson.id, onSaved: (t, k = 'ok') => { setToast({ t, k }); reload(); } } : undefined;

  return (
    <main className="wrap page stack" style={{ ['--gc' as string]: grade?.color, gap: 28 }}>
      <div>
        <div className="crumbs"><Link href="/">Trang chủ</Link><span>›</span>{grade && <><Link href={`/k/${grade.id}`}>{grade.name}</Link><span>›</span></>}<span>Unit {lesson.unit}</span></div>
        <header className="lesson-head ws-head">
          <UnitBanner unit={lesson.unit} title={lesson.title} />
          {edit ? <LessonInfoEditor lesson={lesson} onSaved={edit.onSaved} /> : lesson.summary && <p style={{ margin: 0, maxWidth: 760 }}>{lesson.summary}</p>}
          <div className="meta">
            <span className="chip g">{grade?.name} · Unit {lesson.unit}</span>
            <span><Icon name="book" size={18} />{vocab.length} từ vựng</span>
            <span><Icon name="quiz" size={18} />{nq} câu trắc nghiệm</span>
            <span><Icon name="play" size={18} />{shown.length} trò chơi</span>
            {lesson.topic_tags?.length ? <span>Chủ đề: {lesson.topic_tags.join(', ')}</span> : null}
          </div>
          {me && <div className="actions">
            {plans[0] && <Link className="btn" href={`/day/${plans[0].id}`}><Icon name="teach" size={18} />Dạy theo giáo án</Link>}
            <Link className="btn ghost" href={`/soan/bai/${lesson.id}?tab=plans`}><Icon name="plan" size={18} />Giáo án</Link>
            <Link className="btn ghost" href={`/in/phieu/${lesson.id}`}><Icon name="print" size={18} />In phiếu trắc nghiệm</Link>
            <Link className="btn ghost" href={`/in/the/${lesson.id}`}><Icon name="flashcard" size={18} />In thẻ từ</Link>
            <Link className="btn ghost" href={`/soan/bai/${lesson.id}`}><Icon name="edit" size={18} />{canEditLesson ? 'Soạn bài này' : 'Xem trong khu soạn'}</Link>
          </div>}
        </header>
      </div>
      <nav className="ws-nav" aria-label="Mục trong bài">
        {vocab.length > 0 && <a href="#tu-vung"><Icon name="book" size={16} />Từ vựng</a>}
        {nq > 0 && <a href="#bai-tap"><Icon name="quiz" size={16} />Bài tập</a>}
        <a href="#tro-choi"><Icon name="play" size={16} />Trò chơi</a>
        {me && plans.length > 0 && <a href="#giao-an"><Icon name="plan" size={16} />Giáo án</a>}
        {canEditLesson && <button className={'ws-edit' + (editing ? ' on' : '')} onClick={() => setEditing(e => !e)} aria-pressed={editing}>
          <Icon name={editing ? 'check' : 'edit'} size={16} />{editing ? 'Xong' : 'Chỉnh sửa'}</button>}
      </nav>
      {edit && <p className="ed-hint" role="status"><Icon name="edit" size={18} />Đang chỉnh sửa: bấm vào một từ hoặc một câu hỏi để sửa ngay; dùng nút “Thêm” ở cuối mỗi phần để thêm mới. Bấm “Xong” khi sửa xong.</p>}
      {toast && <div className={'ed-toast ' + toast.k} role="status">{toast.t}</div>}

      {(vocab.length > 0 || edit) && <section id="tu-vung" className="ws-sec">
        <div className="sec-title"><h2>Từ vựng</h2><span className="small muted">{edit ? 'Bấm vào một dòng để sửa từ đó' : 'Bấm biểu tượng loa để nghe đọc'}</span></div>
        <VocabTable vocab={vocab} edit={edit} />
      </section>}

      {(nq > 0 || edit) && <section id="bai-tap" className="ws-sec">
        {edit && drafts > 0 && <p className="ed-hint" style={{ margin: '0 0 12px' }}><Icon name="quiz" size={18} />Có {drafts} câu nháp (chưa chọn đáp án, học sinh chưa thấy) — đánh dấu “Nháp” bên dưới. Bấm vào câu, chọn đáp án đúng rồi Lưu.</p>}
        <Practice qs={edit ? qs : ready} edit={edit} />
      </section>}

      <section id="tro-choi" className="ws-sec">
        <div className="sec-title"><h2>Trò chơi</h2></div>
        {!shown.length ? <p className="empty">Bài này chưa có trò chơi.{me && <> <Link href={`/soan/bai/${lesson.id}/tro-choi/moi`}>Tạo trò chơi đầu tiên</Link></>}</p> :
          <div className="grid wide">
            {shown.map(g => (
              <div key={g.id} className="game-card">
                <div className="head">
                  <GameBadge tpl={g.template_key} />
                  <div><h3>{g.title}</h3><span className="small muted">{tpl(g.template_key)?.name || g.template_key}{!g.published && ' · đang ẩn'}</span></div>
                  {me && me.canEdit(g.owner_id) ? <button className="star" onClick={() => toggleFav(g)} aria-pressed={g.is_favorite} aria-label="Đánh dấu yêu thích">{g.is_favorite ? '★' : '☆'}</button>
                    : g.is_favorite && <span className="star">★</span>}
                </div>
                <div className="row"><span className="chip">{g.players}</span><span className="chip">{g.duration}</span>{g.practice && <span className="chip ok">Có link tự luyện</span>}</div>
                <div className="row">
                  <Link className="btn" href={`/play/${g.id}`}><Icon name="play" size={16} />Chơi</Link>
                  <button className="btn ghost" onClick={() => setRules(g)}>Luật chơi</button>
                  {g.practice && !me && <Link className="btn ghost" href={`/luyen/${g.id}`}><Icon name="phone" size={16} />Tự luyện</Link>}
                  {me && me.canEdit(g.owner_id) && g.template_key !== 'html' && <button className="icon-btn" style={{ minHeight: 44, minWidth: 44 }} onClick={() => setShare(g)} aria-label={`Chia sẻ ${g.title}`} title="Chia sẻ để tự luyện"><Icon name="share" size={18} /></button>}
                </div>
              </div>))}
          </div>}
      </section>

      {me && plans.length > 0 && <section id="giao-an" className="ws-sec">
        <div className="sec-title"><h2>Giáo án</h2></div>
        <div className="grid wide">
          {plans.map(p => <div key={p.id} className="plan-card">
            <div className="head row" style={{ gap: 12 }}><span className="gbadge" style={{ background: 'linear-gradient(150deg,#2f7cf2,#1d4fb0)' }}><Icon name="plan" size={22} /></span>
              <div style={{ flex: 1 }}><h3>{p.title}</h3><span className="small muted">{p.class_name ? `Lớp ${p.class_name} · ` : ''}{p.minutes} phút · {p.steps.length} bước</span></div></div>
            <div className="row"><Link className="btn" href={`/day/${p.id}`}><Icon name="teach" size={16} />Dạy</Link><Link className="btn ghost" href={`/in/giao-an/${p.id}`}><Icon name="print" size={16} />In</Link></div>
          </div>)}
        </div>
      </section>}

      {sessions.length > 0 && <section>
        <div className="sec-title"><h2>Trận gần đây</h2></div>
        <div className="scroll"><table className="t"><thead><tr><th>Thời gian</th><th>Lớp</th><th>Trò chơi</th><th>Tỉ số</th></tr></thead>
          <tbody>{sessions.map(s => <tr key={s.id}><td>{fmtDate(s.played_at)}</td><td>{s.class_name || '—'}</td><td>{games.find(g => g.id === s.game_id)?.title || '—'}</td><td>{s.teams.map(t => `${t.name} ${t.score}`).join(' – ')}</td></tr>)}</tbody>
        </table></div>
      </section>}
      <RulesDialog game={rules} template={rules ? tpl(rules.template_key) : undefined} open={!!rules} onClose={() => setRules(null)} />
      <ShareDialog game={share} open={!!share} onClose={() => setShare(null)} onChanged={reload} />
    </main>
  );
}

/** Sửa tên bài, Unit và mô tả ngay trên trang bài */
function LessonInfoEditor({ lesson, onSaved }: { lesson: Lesson; onSaved: EditCtx['onSaved'] }) {
  const [f, setF] = useState({ unit: lesson.unit, title: lesson.title, summary: lesson.summary || '' });
  const [busy, setBusy] = useState(false);
  const dirty = f.unit !== lesson.unit || f.title !== lesson.title || f.summary !== (lesson.summary || '');
  const save = async () => {
    if (!f.title.trim()) { onSaved('Hãy nhập tên bài.', 'err'); return; }
    setBusy(true);
    const { error } = await sb.from('lessons').update({ unit: f.unit, title: f.title.trim(), summary: f.summary.trim(), updated_at: new Date().toISOString() }).eq('id', lesson.id);
    setBusy(false);
    onSaved(error ? 'Không lưu được: ' + error.message : 'Đã lưu tên bài.', error ? 'err' : 'ok');
  };
  return (
    <form className="ed-card ed-info" onSubmit={e => { e.preventDefault(); save(); }}>
      <label className="f">Unit<input className="in" type="number" min={1} max={20} value={f.unit} onChange={e => setF({ ...f, unit: +e.target.value })} /></label>
      <label className="f">Tên bài<input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
      <label className="f">Mô tả ngắn<input className="in" value={f.summary} onChange={e => setF({ ...f, summary: e.target.value })} /></label>
      <button className="btn" type="submit" disabled={busy || !dirty}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
    </form>
  );
}
