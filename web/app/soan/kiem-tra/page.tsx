'use client';
import { PageHead } from '@/components/PageHead';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { fmtDate } from '@/lib/util';
import { blankSection, countAsked, countItems, newTestId, settingsOf, type Test } from '@/lib/kiemtra';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { qList, readTestDocx } from '@/components/KtImport';
import { OwnerChip, loadNames, useMe } from '@/components/Auth';
import { GradeTabs, gradeKeyOf, useGradeParam } from '@/components/GradeTabs';
import type { Grade } from '@/lib/types';

type Stat = { test_id: string; finished_at: string | null };

export default function TestAdmin() {
  const router = useRouter();
  const me = useMe();
  const { data, error, reload } = useLoad(async () => {
    const [tests, atts, names, grades] = await Promise.all([
      must(sb.from('tests').select('*').order('created_at', { ascending: false })),
      must(sb.from('test_attempts').select('test_id,finished_at').limit(5000)),
      loadNames(),
      must(sb.from('grades').select('*').order('sort_order').order('name')),
    ]);
    return { tests: tests as Test[], atts: atts as Stat[], names, grades: grades as Grade[] };
  }, []);
  const [msg, setMsg] = useState<{ text: string; kind?: 'ok' | 'err' }>({ text: '' });
  const [busy, setBusy] = useState(false);
  const [khoi, setKhoi] = useGradeParam();

  if (error) return <main className="wrap page"><Msg text={/tests|relation|schema cache/i.test(error) ? 'Chưa có bảng bài kiểm tra trên Supabase. Thầy/cô chạy file supabase/011_kiem_tra.sql trong SQL Editor một lần rồi tải lại trang.' : error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  const { atts, names, grades } = data;
  const keyOf = (t: Test) => gradeKeyOf(t.grade_id, grades);
  const tests = data.tests.filter(t => !khoi || keyOf(t) === khoi);
  const gname = (t: Test) => grades.find(g => g.id === t.grade_id)?.name;
  const preset = khoi && khoi !== 'none' ? { grade_id: khoi } : {};
  const count = (id: string) => ({ done: atts.filter(a => a.test_id === id && a.finished_at).length, doing: atts.filter(a => a.test_id === id && !a.finished_at).length });

  const create = async () => {
    setBusy(true);
    const id = newTestId();
    const { error: e } = await sb.from('tests').insert({ id, title: 'Bài kiểm tra mới', subtitle: '', intro: '', sections: [blankSection('choose')], is_open: false, ...preset });
    setBusy(false);
    if (e) return setMsg({ text: e.message, kind: 'err' });
    router.push(`/soan/kiem-tra/${id}`);
  };
  // Tạo bài từ file Word: một phần Chọn đáp án, đáp án đúng = phương án in đậm
  const fromWord = async (f: File | undefined) => {
    if (!f) return;
    setMsg({ text: '' });
    let d;
    try { d = await readTestDocx(f); } catch (e) { return setMsg({ text: String((e as Error).message || e), kind: 'err' }); }
    if (d.noAnswer.length && !confirm(`Đọc được ${d.items.length} câu. Câu ${qList(d.noAnswer)} không thấy đúng một phương án in đậm.\n\nVẫn tạo bài? Vào Soạn đề để chọn đáp án cho các câu này.`)) return;
    setBusy(true);
    const id = newTestId();
    const title = f.name.replace(/\.docx$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 120) || 'Bài kiểm tra mới';
    const sec = { ...blankSection('choose'), name: 'Chọn đáp án', ...(d.instruction ? { title: d.instruction.slice(0, 120) } : {}), items: d.items };
    const { error: e } = await sb.from('tests').insert({ id, title, subtitle: '', intro: '', sections: [sec], is_open: false, ...preset });
    setBusy(false);
    if (e) return setMsg({ text: e.message, kind: 'err' });
    router.push(`/soan/kiem-tra/${id}`);
  };
  const toggle = async (t: Test) => {
    const { error: e } = await sb.from('tests').update({ is_open: !t.is_open, updated_at: new Date().toISOString() }).eq('id', t.id);
    setMsg(e ? { text: e.message, kind: 'err' } : { text: t.is_open ? `Đã đóng “${t.title}”.` : `Đã mở “${t.title}” cho học sinh.`, kind: 'ok' }); reload();
  };
  const copy = async (t: Test) => {
    const id = newTestId();
    const { error: e } = await sb.from('tests').insert({ id, title: (t.title + ' (bản sao)').slice(0, 120), subtitle: t.subtitle, intro: t.intro, cover_url: t.cover_url, sections: t.sections, is_open: false, show_board: t.show_board, ...(t.settings ? { settings: t.settings } : {}), ...(t.grade_id ? { grade_id: t.grade_id, unit: t.unit ?? null } : {}) });
    setMsg(e ? { text: e.message, kind: 'err' } : { text: 'Đã nhân bản — bản sao đang đóng, sửa xong thì mở.', kind: 'ok' }); reload();
  };
  const del = async (t: Test) => {
    const c = count(t.id);
    if (!confirm(`Xóa bài “${t.title}”${c.done + c.doing ? ` và ${c.done + c.doing} lượt làm của học sinh` : ''}? Không khôi phục được.`)) return;
    const { error: e } = await sb.from('tests').delete().eq('id', t.id);
    setMsg(e ? { text: e.message, kind: 'err' } : { text: 'Đã xóa.', kind: 'ok' }); reload();
  };

  return (
    <main className="wrap page stack">
      <PageHead crumbs={[{ label: 'Soạn bài', href: '/soan' }, { label: 'Bài kiểm tra' }]} title="Bài kiểm tra" icon="aplus" tone="#b7791f"
        sub="Soạn đề, mở/đóng cho học sinh và xem kết quả từng em."
        right={<span className="row">
          <label className={'btn ghost kt-upbtn' + (busy ? ' disabled' : '')} title="Đề trắc nghiệm A–D trong file .docx; đáp án đúng là phương án in đậm">
            <Icon name="upload" size={18} />Tạo từ file Word
            <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={busy} onChange={e => { fromWord(e.target.files?.[0]); e.target.value = ''; }} aria-label="Chọn file Word để tạo bài kiểm tra" />
          </label>
          <button className="btn" onClick={create} disabled={busy}><Icon name="plus" size={18} />Tạo bài kiểm tra{khoi && khoi !== 'none' ? ` (${grades.find(g => g.id === khoi)?.name || ''})` : ''}</button>
        </span>} />
      <Msg text={msg.text} kind={msg.kind} />
      <GradeTabs grades={grades} count={k => data.tests.filter(t => !k || keyOf(t) === k).length} value={khoi} onChange={setKhoi} />
      {!tests.length && <p className="card muted">{data.tests.length ? 'Khối này chưa có bài kiểm tra nào. Bấm “Tạo bài kiểm tra” để tạo bài cho khối này.' : 'Chưa có bài kiểm tra nào. Bấm “Tạo bài kiểm tra” để bắt đầu.'}</p>}
      <div className="kt-admin-list">
        {tests.map(t => {
          const c = count(t.id);
          return (
            <article key={t.id} className={'kt-admin-card' + (t.is_open ? ' open' : '')}>
              <div className="kt-admin-main">
                {t.cover_url ? <img className="kt-thumb" src={t.cover_url} alt="" /> : <span className="gbadge t-quiz"><Icon name="check" size={22} /></span>}
                <div style={{ minWidth: 0 }}>
                  <h3><Link href={`/soan/kiem-tra/${t.id}`}>{t.title}</Link></h3>
                  <p className="muted"><OwnerChip owner={t.owner_id} names={names} /> {[gname(t) ? gname(t) + (t.unit ? ` · Unit ${t.unit}` : '') : 'Chưa xếp khối', t.subtitle, `${t.sections.length} phần · ${countAsked(t) < countItems(t) ? `${countAsked(t)}/${countItems(t)}` : countItems(t)} câu`, settingsOf(t).minutes ? `${settingsOf(t).minutes} phút` : '', settingsOf(t).mode === 'thi' ? 'chế độ thi' : '', t.updated_at || t.created_at ? 'sửa ' + fmtDate(t.updated_at || t.created_at) : ''].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
              <div className="kt-admin-stats">
                <span><b>{c.done}</b> đã nộp</span>
                <span><b>{c.doing}</b> đang làm</span>
              </div>
              <label className="kt-switch" title="Cho học sinh vào làm">
                <input type="checkbox" checked={t.is_open} disabled={!me?.canEdit(t.owner_id)} onChange={() => toggle(t)} />
                <span>{t.is_open ? 'Đang mở' : 'Đã đóng'}</span>
              </label>
              <div className="kt-admin-acts">
                <Link className="btn small" href={`/soan/kiem-tra/${t.id}`}><Icon name={me?.canEdit(t.owner_id) ? 'edit' : 'eye'} size={15} />{me?.canEdit(t.owner_id) ? 'Soạn đề' : 'Xem đề'}</Link>
                <Link className="btn ghost small" href={`/soan/kiem-tra/${t.id}/ket-qua`}><Icon name="quiz" size={15} />Kết quả</Link>
                <button className="icon-btn" onClick={() => copy(t)} title="Nhân bản" aria-label={`Nhân bản ${t.title}`}><Icon name="copy" size={16} /></button>
                {me?.canEdit(t.owner_id) && <button className="icon-btn" onClick={() => del(t)} title="Xóa" aria-label={`Xóa ${t.title}`}><Icon name="trash" size={16} /></button>}
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
