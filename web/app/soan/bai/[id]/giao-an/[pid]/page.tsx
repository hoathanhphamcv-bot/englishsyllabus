'use client';
import { PageHead } from '@/components/PageHead';
import { ClassInput } from '@/components/ClassInput';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { STAGES, stageOf, type Game, type Grade, type Lesson, type LessonPlan, type PlanStep, type Template } from '@/lib/types';
import { Loading, Msg } from '@/components/ui';
import { useMe } from '@/components/Auth';
import { GameBadge, Icon } from '@/components/Icon';

type F = { title: string; class_name: string; minutes: number; objectives: string; steps: PlanStep[]; published: boolean };

const blankSteps = (): PlanStep[] => STAGES.map(s => ({ stage: s.key, minutes: s.minutes, activity: '', game_id: null, note: '' }));

/** Soạn giáo án 5 bước: số phút mỗi bước, hoạt động, trò chơi gắn kèm; thanh tổng phút đổi màu khi lệch thời lượng tiết */
export default function PlanEditor() {
  const { id, pid } = useParams<{ id: string; pid: string }>();
  const router = useRouter();
  const isNew = pid === 'moi';
  const me = useMe();
  const { data, error } = useLoad(async () => {
    const [lesson, games, templates, plan] = await Promise.all([
      must(sb.from('lessons').select('*').eq('id', id).maybeSingle()),
      must(sb.from('games').select('*').eq('lesson_id', id).order('created_at')),
      must(sb.from('game_templates').select('*')),
      isNew ? Promise.resolve(null) : must(sb.from('lesson_plans').select('*').eq('id', pid).maybeSingle()),
    ]);
    const l = lesson as Lesson | null;
    const grade = l?.grade_id ? await must(sb.from('grades').select('*').eq('id', l.grade_id).maybeSingle()) as Grade | null : null;
    return { lesson: l, grade, games: games as Game[], templates: templates as Template[], plan: plan as LessonPlan | null };
  }, [id, pid]);
  const [f, setF] = useState<F | null>(null);
  const [msg, setMsg] = useState<{ t: string; k?: 'ok' | 'err' }>({ t: '' });
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!data?.lesson || f) return;
    const p = data.plan;
    setF(p ? { title: p.title, class_name: p.class_name || '', minutes: p.minutes, objectives: (p.objectives || []).join('\n'), steps: p.steps?.length ? p.steps : blankSteps(), published: p.published }
      : { title: `Unit ${data.lesson.unit} · ${data.lesson.title}`, class_name: '', minutes: 45, objectives: '', steps: blankSteps(), published: true });
  }, [data, f]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    addEventListener('beforeunload', h); return () => removeEventListener('beforeunload', h);
  }, [dirty]);

  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data || !f) return <main className="wrap page"><Loading /></main>;
  if (!data.lesson) return <main className="wrap page"><p className="empty">Không tìm thấy bài này.</p></main>;
  if (!isNew && !data.plan) return <main className="wrap page"><p className="empty">Không tìm thấy giáo án này. <Link href={`/soan/bai/${id}?tab=plans`}>Về danh sách giáo án</Link></p></main>;
  if (!isNew && !me?.canEdit(data.plan?.owner_id)) return <main className="wrap page stack"><p className="readonly-note">Đây là giáo án của giáo viên khác — thầy/cô chỉ dùng được, không sửa được.</p><div className="row"><Link className="btn" href={`/day/${pid}`}>{'Dạy'}</Link><Link className="btn ghost" href={`/soan/bai/${id}`}>Về bài học</Link></div></main>;
  const { lesson, grade, games, templates } = data;

  const set = (p: Partial<F>) => { setF({ ...f, ...p }); setDirty(true); };
  const setStep = (i: number, p: Partial<PlanStep>) => set({ steps: f.steps.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const move = (i: number, d: number) => { const s = [...f.steps]; const j = i + d; if (j < 0 || j >= s.length) return; [s[i], s[j]] = [s[j], s[i]]; set({ steps: s }); };
  const addStep = () => set({ steps: [...f.steps, { stage: 'practice', minutes: 5, activity: '', game_id: null, note: '' }] });
  const delStep = (i: number) => set({ steps: f.steps.filter((_, j) => j !== i) });
  const sum = f.steps.reduce((s, x) => s + (Number(x.minutes) || 0), 0);
  const ok = sum === f.minutes;
  const tplName = (k: string) => templates.find(t => t.key === k)?.name || k;

  const save = async (thenTeach = false) => {
    if (!f.title.trim()) { setMsg({ t: 'Hãy đặt tên giáo án.', k: 'err' }); return; }
    const row = {
      lesson_id: id, title: f.title.trim(), class_name: f.class_name.trim(), minutes: f.minutes, published: f.published,
      objectives: f.objectives.split('\n').map(s => s.trim()).filter(Boolean), updated_at: new Date().toISOString(),
      steps: f.steps.map(s => ({ stage: s.stage, minutes: Math.max(0, Math.round(Number(s.minutes) || 0)), activity: s.activity.trim(), game_id: s.game_id || null, note: s.note.trim() })),
    };
    setMsg({ t: 'Đang lưu…' });
    const res = isNew ? await sb.from('lesson_plans').insert(row).select('id').single() : await sb.from('lesson_plans').update(row).eq('id', pid).select('id').single();
    if (res.error) { setMsg({ t: 'Không lưu được: ' + res.error.message, k: 'err' }); return; }
    setDirty(false); setMsg({ t: 'Đã lưu giáo án.', k: 'ok' });
    const nid = (res.data as { id: string }).id;
    if (thenTeach) router.push(`/day/${nid}`); else if (isNew) router.replace(`/soan/bai/${id}/giao-an/${nid}`);
  };

  return (
    <main className="wrap page stack" style={{ ['--gc' as string]: grade?.color, gap: 20 }}>
      <div>
        <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: `Unit ${lesson.unit}: ${lesson.title}`, href: `/soan/bai/${id}?tab=plans` }, { label: 'Giáo án' }]}
          title={isNew ? 'Soạn giáo án mới' : 'Sửa giáo án'} icon="plan" tone={grade?.color}
          right={<>
            {!isNew && <Link className="btn ghost" href={`/in/giao-an/${pid}`}><Icon name="print" size={18} />In</Link>}
            <button className="btn ghost" onClick={() => save(false)}>Lưu</button>
            <button className="btn" onClick={() => save(true)}><Icon name="teach" size={18} />Lưu và dạy</button>
          </>} />
        <Msg text={msg.t} kind={msg.k} />
      </div>

      <section className="card stack">
        <div className="g4">
          <label className="f" style={{ gridColumn: 'span 2' }}>Tên giáo án<input className="in" value={f.title} onChange={e => set({ title: e.target.value })} /></label>
          <label className="f">Lớp<ClassInput className="in" value={f.class_name} onChange={e => set({ class_name: e.target.value })} placeholder="8A1" maxLength={30} /></label>
          <label className="f">Thời lượng tiết<select className="in" value={f.minutes} onChange={e => set({ minutes: +e.target.value })}>{[35, 40, 45, 50, 60, 90].map(n => <option key={n} value={n}>{n} phút</option>)}</select></label>
          <label className="f full">Mục tiêu (mỗi dòng một mục tiêu)<textarea className="in" rows={3} value={f.objectives} onChange={e => set({ objectives: e.target.value })} placeholder={'Nhớ và dùng đúng 20 từ vựng về ngày Tết\nLàm đúng câu trắc nghiệm ngữ pháp của Unit 5'} /></label>
          <label className="row full" style={{ fontWeight: 600 }}><input type="checkbox" checked={f.published} onChange={e => set({ published: e.target.checked })} />Hiện giáo án này ở trang bài (chỉ giáo viên thấy nút Dạy)</label>
        </div>
      </section>

      <section className="card stack" style={{ gap: 10 }}>
        <div className="row between"><b>Phân bổ thời gian</b><span><span className={'total ' + (ok ? 'ok' : 'off')}>{sum}</span><span className="muted"> / {f.minutes} phút</span></span></div>
        <div className="plan-bar" aria-hidden="true">{f.steps.map((s, i) => <i key={i} className={`st-${s.stage}`} style={{ width: `${(Number(s.minutes) || 0) / Math.max(sum, f.minutes) * 100}%`, background: 'var(--sc)' }} />)}</div>
        {!ok && <span className="msg err" style={{ color: 'var(--warn)' }}>{sum > f.minutes ? `Vượt ${sum - f.minutes} phút so với tiết ${f.minutes} phút.` : `Còn trống ${f.minutes - sum} phút.`}</span>}
        <div className="plan-legend">{STAGES.map(s => <span key={s.key} className={`st-${s.key}`}><i style={{ background: 'var(--sc)' }} />{s.name} · {s.vi}</span>)}</div>
      </section>

      <div className="stack" style={{ gap: 14 }}>
        {f.steps.map((s, i) => {
          const st = stageOf(s.stage); const g = games.find(x => x.id === s.game_id);
          return <section key={i} className={`stage-card st-${s.stage}`}>
            <div className="stage-head">
              <span className="stage-dot">{i + 1}</span>
              <select className="in" style={{ width: 'auto', fontWeight: 700 }} value={s.stage} onChange={e => setStep(i, { stage: e.target.value as PlanStep['stage'] })} aria-label="Bước">
                {STAGES.map(x => <option key={x.key} value={x.key}>{x.name} · {x.vi}</option>)}</select>
              <label className="mins small"><Icon name="clock" size={18} /><input className="in" type="number" min={0} max={120} value={s.minutes} onChange={e => setStep(i, { minutes: +e.target.value })} aria-label="Số phút" />phút</label>
              <span className="muted small" style={{ flex: 1 }}>{st.hint}</span>
              <div className="row" style={{ gap: 4 }}>
                <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Chuyển bước lên"><Icon name="up" size={16} /></button>
                <button className="icon-btn" onClick={() => move(i, 1)} disabled={i === f.steps.length - 1} aria-label="Chuyển bước xuống"><Icon name="down" size={16} /></button>
                <button className="icon-btn" onClick={() => delStep(i)} aria-label="Xóa bước"><Icon name="trash" size={16} /></button>
              </div>
            </div>
            <label className="f">Hoạt động của giáo viên và học sinh<textarea className="in" rows={2} value={s.activity} onChange={e => setStep(i, { activity: e.target.value })} placeholder="Ví dụ: Chia 2 đội chơi Săn Lì Xì với câu trắc nghiệm của phiếu." /></label>
            <div className="g2">
              <label className="f">Trò chơi dùng trong bước này
                <select className="in" value={s.game_id || ''} onChange={e => setStep(i, { game_id: e.target.value || null })}>
                  <option value="">— Không dùng trò chơi —</option>
                  {games.map(x => <option key={x.id} value={x.id}>{x.title} ({tplName(x.template_key)})</option>)}
                </select></label>
              <label className="f">Ghi chú (đồ dùng, lưu ý)<input className="in" value={s.note} onChange={e => setStep(i, { note: e.target.value })} placeholder="Máy chiếu, phiếu in đề A/B…" /></label>
            </div>
            {g && <div className="row small muted"><GameBadge tpl={g.template_key} /><span>Khi dạy, bấm “Mở trò chơi” ở bước này để chơi “{g.title}” ngay trên màn hình.</span></div>}
          </section>;
        })}
        <div className="row"><button className="btn ghost" onClick={addStep}><Icon name="plus" size={18} />Thêm bước</button>
          {!games.length && <span className="muted small">Bài này chưa có trò chơi. <Link href={`/soan/bai/${id}/tro-choi/moi`}>Tạo trò chơi</Link> để gắn vào giáo án.</span>}</div>
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={() => save(false)}>Lưu giáo án</button>
        <button className="btn" onClick={() => save(true)}><Icon name="teach" size={18} />Lưu và dạy</button>
      </div>
    </main>
  );
}
