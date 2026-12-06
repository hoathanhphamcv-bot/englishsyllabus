'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { stageOf, type Game, type Grade, type Lesson, type LessonPlan, type Template } from '@/lib/types';
import { Icon } from '@/components/Icon';
import { NotConfigured } from '@/components/ui';

/** In giáo án: bảng 5 bước (thời gian, hoạt động, trò chơi / đồ dùng) trên khổ A4 */
export default function PrintPlan() {
  const { pid } = useParams<{ pid: string }>();
  const { data, error } = useLoad(async () => {
    const plan = await must(sb.from('lesson_plans').select('*').eq('id', pid).maybeSingle()) as LessonPlan | null;
    if (!plan) return null;
    const [lesson, games, templates] = await Promise.all([
      must(sb.from('lessons').select('*').eq('id', plan.lesson_id).maybeSingle()),
      must(sb.from('games').select('*').eq('lesson_id', plan.lesson_id)),
      must(sb.from('game_templates').select('*')),
    ]);
    const l = lesson as Lesson | null;
    const grade = l?.grade_id ? await must(sb.from('grades').select('*').eq('id', l.grade_id).maybeSingle()) as Grade | null : null;
    return { plan, lesson: l, grade, games: games as Game[], templates: templates as Template[] };
  }, [pid]);
  const [school, setSchool] = useState(() => { try { return localStorage.getItem('phieu-truong') || ''; } catch { return ''; } });
  const [teacher, setTeacher] = useState('');
  const [date, setDate] = useState('');

  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (error) return <main className="wrap page"><p className="empty">{error}</p></main>;
  if (data === null) return <main className="wrap page"><p className="empty">Không tìm thấy giáo án này.</p></main>;
  if (!data) return <main className="wrap page"><p className="muted">Đang tải giáo án…</p></main>;
  const { plan, lesson, grade, games, templates } = data;
  const total = plan.steps.reduce((s, x) => s + (Number(x.minutes) || 0), 0);
  const gameLine = (gid: string | null) => { const g = games.find(x => x.id === gid); return g ? `Trò chơi: ${g.title} (${templates.find(t => t.key === g.template_key)?.name || g.template_key})` : ''; };

  return (
    <>
      <div className="print-ui">
        <div className="wrap">
          <div className="row between"><div className="row"><Link className="btn ghost small" href={lesson ? `/soan/bai/${lesson.id}/giao-an/${plan.id}` : '/'}>← Về giáo án</Link><h2 style={{ margin: 0 }}>In giáo án</h2></div>
            <button className="btn" onClick={() => window.print()}><Icon name="print" size={18} />In / Lưu PDF</button></div>
          <div className="opts">
            <label className="f" style={{ flex: 2 }}>Trường<input className="in" value={school} onChange={e => setSchool(e.target.value)} placeholder="Trường THCS …" /></label>
            <label className="f" style={{ flex: 2 }}>Giáo viên<input className="in" value={teacher} onChange={e => setTeacher(e.target.value)} /></label>
            <label className="f">Ngày dạy<input className="in" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          </div>
        </div>
      </div>
      <div className="papers">
        <article className="paper">
          <div className="ph"><span><b>{school || 'Trường ……………………………'}</b><br />Giáo viên: {teacher || '……………………'}</span>
            <span style={{ textAlign: 'right' }}>Ngày dạy: {date ? new Date(date).toLocaleDateString('vi-VN') : '……/……/……'}<br />Lớp: {plan.class_name || '……'} · {plan.minutes} phút</span></div>
          <h1>{plan.title}</h1>
          <p className="sub">{grade?.name}{grade?.curriculum ? ` · ${grade.curriculum}` : ''}{lesson ? ` · Unit ${lesson.unit}: ${lesson.title}` : ''}</p>
          {plan.objectives?.length > 0 && <><h3>I. Mục tiêu</h3><ul>{plan.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul></>}
          <h3>{plan.objectives?.length ? 'II.' : 'I.'} Tiến trình dạy học ({total} phút)</h3>
          <table className="pt">
            <thead><tr><th style={{ width: '24mm' }}>Bước</th><th style={{ width: '16mm' }}>Thời gian</th><th>Hoạt động của giáo viên và học sinh</th><th style={{ width: '48mm' }}>Trò chơi / đồ dùng</th></tr></thead>
            <tbody>{plan.steps.map((s, i) => { const st = stageOf(s.stage); return <tr key={i}>
              <td><b>{i + 1}. {st.name}</b><br /><span style={{ color: '#555' }}>{st.vi}</span></td><td>{s.minutes} phút</td>
              <td style={{ whiteSpace: 'pre-wrap' }}>{s.activity || '—'}</td><td>{[gameLine(s.game_id), s.note].filter(Boolean).join('\n') || '—'}</td></tr>; })}</tbody>
          </table>
          <h3 style={{ marginTop: '6mm' }}>{plan.objectives?.length ? 'III.' : 'II.'} Rút kinh nghiệm</h3>
          <div style={{ borderBottom: '1px dotted #555', height: '8mm' }} /><div style={{ borderBottom: '1px dotted #555', height: '8mm' }} /><div style={{ borderBottom: '1px dotted #555', height: '8mm' }} />
          <p className="foot">Soạn bằng English Syllabus</p>
        </article>
      </div>
    </>
  );
}
