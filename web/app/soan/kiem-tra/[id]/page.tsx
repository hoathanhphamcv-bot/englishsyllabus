'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { LETTERS } from '@/lib/util';
import {
  KIND_LABEL, MAX_MINUTES, blankItem, blankSection, countAsked, countItems, joinWords, pickOf, scramble, settingsOf, splitSentence,
  type Test, type TestItem, type TestKind, type TestSection, type TestSettings,
} from '@/lib/kiemtra';
import { BulkAdd, BankImport, DocxImport } from '@/components/KtImport';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { MediaField } from '@/components/Media';
import { KtHead } from '@/components/KtHead';
import { useMe } from '@/components/Auth';
import type { Grade } from '@/lib/types';
import { LOAIS, LOAI_LABEL, type DayLop } from '@/lib/caday';

const KINDS: TestKind[] = ['choose', 'write', 'order'];
const KIND_HELP: Record<TestKind, string> = {
  choose: 'Học sinh bấm chọn 1 trong 2–4 đáp án (A–D).',
  write: 'Học sinh gõ câu trả lời. Máy chấm không phân biệt hoa/thường, dấu câu; isn’t = is not.',
  order: 'Học sinh chạm các thẻ từ theo đúng thứ tự để ghép câu.',
};

/** Kiểm tra đề trước khi lưu: lỗi (chặn lưu) và lưu ý */
function validate(t: Test) {
  const errs: string[] = [], warns: string[] = [];
  if (!t.title.trim()) errs.push('Bài kiểm tra cần có tên.');
  if (!t.sections.length) errs.push('Cần ít nhất một phần.');
  t.sections.forEach((s, si) => {
    const P = `Phần ${si + 1}`;
    if (!s.items.length) errs.push(`${P}: chưa có câu nào.`);
    s.items.forEach((it, i) => {
      const Q = `${P}, câu ${i + 1}`;
      if (s.kind !== 'choose' && !(it.answers[0] || '').trim()) errs.push(`${Q}: chưa có đáp án.`);
      if (s.kind === 'choose') {
        const opts = (it.options || []).map(o => o.trim()).filter(Boolean);
        if (opts.length < 2) errs.push(`${Q}: cần ít nhất 2 lựa chọn.`);
        else if (!opts.includes((it.answers[0] || '').trim())) errs.push(`${Q}: chưa chọn đáp án đúng.`);
        if (new Set(opts.map(o => o.toLowerCase())).size !== opts.length) warns.push(`${Q}: có hai lựa chọn giống nhau.`);
      }
      if (s.kind === 'order') {
        const w = it.words || [];
        if (w.length < 2) errs.push(`${Q}: cần ít nhất 2 thẻ từ.`);
        else if ([...w].sort().join('\u0001') !== [...splitSentence(it.answers[0] || '')].sort().join('\u0001')) warns.push(`${Q}: thẻ từ chưa khớp với câu đúng — kiểm tra lại.`);
      }
      if (s.kind !== 'order' && !it.cue.trim() && !it.image) warns.push(`${Q}: chưa có đề (chữ hoặc ảnh).`);
    });
    if (s.pick && s.pick > s.items.length) warns.push(`${P}: số câu học sinh làm (${s.pick}) lớn hơn số câu trong đề — học sinh sẽ làm hết ${s.items.length} câu.`);
  });
  const st = settingsOf(t);
  if (!st.classes.length) warns.push('Chưa chọn lớp làm bài (Thông tin & cài đặt): học sinh sẽ tự gõ tên lớp, thống kê theo lớp dễ bị lệch.');
  if (st.minutes && st.mode === 'luyen') warns.push('Có giới hạn thời gian ở chế độ Luyện tập: học sinh phải làm đúng mới sang câu sau, câu chưa tới khi hết giờ tính là chưa làm. Cân nhắc chọn chế độ Thi.');
  return { errs, warns };
}

export default function TestEditor() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const { data, error } = useLoad(async () => (await must(sb.from('tests').select('*').eq('id', id).maybeSingle())) as Test | null, [id]);
  const { data: grades } = useLoad(async () => (await must(sb.from('grades').select('*').order('sort_order').order('name'))) as Grade[], []);
  const [t, setT] = useState<Test | null>(null);
  const [dirty, setDirty] = useState(false);
  const [sel, setSel] = useState<'info' | number>('info');
  const [msg, setMsg] = useState<{ text: string; kind?: 'ok' | 'err' }>({ text: '' });
  const [saving, setSaving] = useState(false);
  const [showErr, setShowErr] = useState(false);
  const [tool, setTool] = useState<'' | 'bulk' | 'bank' | 'docx'>('');
  const nextTool = useRef<'' | 'docx'>(''); // công cụ mở sẵn khi chuyển sang phần vừa thêm
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setT(data);
    // mở thẳng một câu: /soan/kiem-tra/<id>?s=1&q=3 (từ trang Kết quả)
    const qs = new URLSearchParams(location.search), si = Number(qs.get('s')), qi = Number(qs.get('q'));
    if (qs.get('s') !== null && data.sections[si]) { setSel(si); if (data.sections[si].items[qi]) setFocus(`${si}-${qi}`); }
    else setSel(data.sections.length ? 0 : 'info');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  useEffect(() => {
    if (!focus) return;
    const h = setTimeout(() => { const el = document.getElementById('kt-q-' + focus); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true }); }, 120);
    const off = setTimeout(() => setFocus(null), 4000);
    return () => { clearTimeout(h); clearTimeout(off); };
  }, [focus]);
  useEffect(() => { setTool(nextTool.current); nextTool.current = ''; }, [sel]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (data === null || (data && !t)) return <main className="wrap page"><Loading /></main>;
  if (!data || !t) return <main className="wrap page"><Msg text="Không tìm thấy bài kiểm tra." kind="err" /><Link className="btn ghost" href="/soan/kiem-tra">Quay lại</Link></main>;

  const canEdit = !!me?.canEdit(t.owner_id);
  const set = (patch: Partial<Test>) => { setT({ ...t, ...patch }); setDirty(true); setMsg({ text: '' }); };
  const setSec = (si: number, patch: Partial<TestSection>) => set({ sections: t.sections.map((s, j) => (j === si ? { ...s, ...patch } : s)) });
  const { errs, warns } = validate(t);
  const st = settingsOf(t);
  const setSt = (patch: TestSettings) => set({ settings: { ...st, ...patch } });

  const save = async () => {
    setShowErr(true);
    if (errs.length) { setMsg({ text: `Chưa lưu được: còn ${errs.length} lỗi (xem danh sách bên dưới).`, kind: 'err' }); return; }
    setSaving(true);
    const clean = t.sections.map(({ pick, ...s }) => ({
      ...s, name: s.name.trim() || KIND_LABEL[s.kind], title: s.title.trim(), guide: s.guide.trim(), example: s.example.trim(),
      ...(pick && pick > 0 && pick < s.items.length ? { pick: Math.floor(pick) } : {}),
      items: s.items.map(it => {
        const out: TestItem = { cue: it.cue.trim(), answers: it.answers.map(a => a.trim()).filter(Boolean) };
        if (it.image) out.image = it.image;
        if (s.kind === 'choose') out.options = (it.options || []).map(o => o.trim()).filter(Boolean);
        if (s.kind === 'order') out.words = (it.words || []).filter(Boolean);
        return out;
      }),
    }));
    const { error: e } = await sb.from('tests').update({
      title: t.title.trim(), subtitle: t.subtitle.trim(), intro: t.intro.trim(), cover_url: t.cover_url || null,
      sections: clean, is_open: t.is_open, show_board: t.show_board, settings: st, grade_id: t.grade_id || null, unit: t.unit || null, updated_at: new Date().toISOString(),
    }).eq('id', t.id);
    setSaving(false);
    if (e) return setMsg({ text: 'Lưu không thành công: ' + e.message, kind: 'err' });
    setT({ ...t, sections: clean, settings: st }); setDirty(false); setShowErr(false);
    setMsg({ text: 'Đã lưu. Học sinh mở link sẽ thấy đề mới.', kind: 'ok' });
  };

  const addSection = (kind: TestKind) => { set({ sections: [...t.sections, blankSection(kind)] }); setSel(t.sections.length); };
  const moveSection = (si: number, d: -1 | 1) => {
    const j = si + d; if (j < 0 || j >= t.sections.length) return;
    const a = [...t.sections]; [a[si], a[j]] = [a[j], a[si]]; set({ sections: a }); setSel(j);
  };
  const delSection = (si: number) => {
    if (!confirm(`Xóa phần ${si + 1} “${t.sections[si].name}” (${t.sections[si].items.length} câu)?`)) return;
    set({ sections: t.sections.filter((_, j) => j !== si) }); setSel(t.sections.length > 1 ? Math.max(0, si - 1) : 'info');
  };

  const saveBtn = (
    <>
      {dirty && <span className="chip warn">Chưa lưu</span>}
      <button className="btn" onClick={save} disabled={saving || !dirty}><Icon name="check" size={17} />{saving ? 'Đang lưu…' : dirty ? 'Lưu thay đổi' : 'Đã lưu'}</button>
    </>
  );

  return (
    <main className="wrap page stack">
      <KtHead test={t} tab="de" right={canEdit ? saveBtn : undefined} />
      <Msg text={msg.text} kind={msg.kind} />
      {!canEdit && <p className="readonly-note">Đề này của giáo viên khác — thầy/cô xem được, muốn sửa thì bấm Nhân bản ở danh sách bài kiểm tra.</p>}
      {showErr && (errs.length > 0 || warns.length > 0) && (
        <div className="kt-issues">
          {errs.map((e, i) => <p key={'e' + i} className="bad">✗ {e}</p>)}
          {warns.map((e, i) => <p key={'w' + i}>⚠ {e}</p>)}
        </div>
      )}
      <div className="kt-admin">
        <aside className="kt-outline">
          <button className={sel === 'info' ? 'on' : ''} onClick={() => setSel('info')}><Icon name="edit" size={16} /><span>Thông tin & cài đặt<small>{t.is_open ? 'Đang mở' : 'Đã đóng'} · {st.minutes ? st.minutes + ' phút' : 'không giới hạn giờ'} · {countAsked(t) < countItems(t) ? `${countAsked(t)}/${countItems(t)}` : countItems(t)} câu</small></span></button>
          <p className="kt-outline-h">Các phần</p>
          {t.sections.map((s, si) => (
            <button key={si} className={sel === si ? 'on' : ''} onClick={() => setSel(si)}>
              <span className="kt-num">{si + 1}</span>
              <span>{s.name || KIND_LABEL[s.kind]}<small>{KIND_LABEL[s.kind]} · {pickOf(s) < s.items.length ? `làm ${pickOf(s)}/${s.items.length}` : s.items.length} câu</small></span>
            </button>
          ))}
          {canEdit && <div className="kt-addsec">
            <p className="kt-outline-h">Thêm phần</p>
            {KINDS.map(k => <button key={k} className="btn ghost small" onClick={() => addSection(k)}><Icon name="plus" size={14} />{KIND_LABEL[k]}</button>)}
            <button className="btn ghost small" onClick={() => { nextTool.current = 'docx'; addSection('choose'); }} title="Thêm phần Chọn đáp án từ file Word, đáp án đúng là phương án in đậm"><Icon name="upload" size={14} />Từ file Word</button>
          </div>}
        </aside>

        <fieldset className="ro" disabled={!canEdit}>
        <section className="kt-panel">
          {sel === 'info' ? (
            <div className="stack">
              <h2>Thông tin chung</h2>
              <label className="f">Tên bài kiểm tra<input className="in" value={t.title} maxLength={120} onChange={e => set({ title: e.target.value })} /></label>
              <div className="g2">
                <label className="f">Khối lớp
                  <select className="in" value={t.grade_id || ''} onChange={e => set({ grade_id: e.target.value || null })}>
                    <option value="">— Chưa xếp khối —</option>
                    {(grades || []).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </label>
                <label className="f">Unit (không bắt buộc)
                  <input className="in" type="number" min={1} max={20} value={t.unit || ''} placeholder="Ví dụ: 5"
                    onChange={e => { const n = Math.round(Number(e.target.value)); set({ unit: n >= 1 && n <= 20 ? n : null }); }} />
                </label>
                <label className="f">Dòng nhỏ phía trên (ví dụ: UNIT 4 · WRITING 1)<input className="in" value={t.subtitle} maxLength={80} onChange={e => set({ subtitle: e.target.value })} /></label>
                <label className="f">Lời giới thiệu<input className="in" value={t.intro} maxLength={400} onChange={e => set({ intro: e.target.value })} /></label>
              </div>
              <ClassPicker owner={t.owner_id || me?.profile.id || ''} value={st.classes} onChange={classes => setSt({ classes })} />
              <MediaField kind="image" folder="kiem-tra" value={t.cover_url || ''} onChange={u => set({ cover_url: u || null })} />
              <div className="kt-toggles">
                <label className="kt-switch"><input type="checkbox" checked={t.is_open} onChange={e => set({ is_open: e.target.checked })} /><span>Mở cho học sinh vào làm</span></label>
                <label className="kt-switch"><input type="checkbox" checked={t.show_board} onChange={e => set({ show_board: e.target.checked })} /><span>Hiện bảng xếp hạng cho học sinh sau khi nộp</span></label>
              </div>

              <h2 style={{ marginTop: 14 }}>Cài đặt làm bài</h2>
              <div className="kt-set">
                <div className="f"><span>Chế độ</span>
                  <div className="kt-kinds" role="radiogroup" aria-label="Chế độ làm bài">
                    <button role="radio" aria-checked={st.mode === 'luyen'} className={st.mode === 'luyen' ? 'on' : ''} onClick={() => setSt({ mode: 'luyen' })}>Luyện tập</button>
                    <button role="radio" aria-checked={st.mode === 'thi'} className={st.mode === 'thi' ? 'on' : ''} onClick={() => setSt({ mode: 'thi' })}>Thi</button>
                  </div>
                  <small className="muted">{st.mode === 'thi'
                    ? 'Mỗi câu trả lời một lần, không báo đúng/sai; học sinh đi lại tự do giữa các câu và nộp khi xong. Điểm = số câu đúng.'
                    : 'Sai thì làm lại đến khi đúng (có đáp án mẫu) mới sang câu sau. Điểm = số câu đúng ngay lần đầu.'}</small>
                </div>
                <div className="f"><span>Thời gian làm bài</span>
                  <div className="row kt-minutes">
                    <input className="in" type="number" min={0} max={MAX_MINUTES} step={1} value={st.minutes || ''} placeholder="0" aria-label="Số phút"
                      onChange={e => setSt({ minutes: Math.max(0, Math.min(MAX_MINUTES, Math.round(Number(e.target.value) || 0))) })} />
                    <span>phút</span>
                    {[0, 10, 15, 20, 30, 45].map(m => (
                      <button key={m} type="button" className={'chip-btn' + (st.minutes === m ? ' on' : '')} onClick={() => setSt({ minutes: m })}>{m ? m + "'" : 'Không giới hạn'}</button>
                    ))}
                  </div>
                  <small className="muted">{st.minutes ? `Đồng hồ đếm ngược ${st.minutes} phút từ lúc học sinh bấm Bắt đầu; hết giờ bài tự nộp.` : 'Không giới hạn thời gian (0 phút).'}</small>
                </div>
              </div>

              <div className="f"><span>Số câu học sinh làm <small className="muted">(để trống = làm hết; ít hơn số câu trong đề thì mỗi em rút ngẫu nhiên một bộ khác nhau)</small></span>
                <table className="t kt-picks">
                  <thead><tr><th>Phần</th><th>Câu trong đề</th><th>Học sinh làm</th></tr></thead>
                  <tbody>
                    {t.sections.map((s, si) => (
                      <tr key={si}>
                        <td>{si + 1}. {s.name || KIND_LABEL[s.kind]}</td>
                        <td>{s.items.length}</td>
                        <td><PickInput s={s} onChange={pick => setSec(si, { pick })} /></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td>Tổng</td><td>{countItems(t)}</td><td><b>{countAsked(t)}</b> câu</td></tr></tfoot>
                </table>
              </div>

              <div className="kt-toggles">
                <label className="kt-switch"><input type="checkbox" checked={st.shuffle} onChange={e => setSt({ shuffle: e.target.checked })} /><span>Trộn thứ tự câu hỏi trong mỗi phần<small className="muted kt-note">Không nên bật nếu các câu đi theo cặp (Question/Answer).</small></span></label>
                <label className="kt-switch"><input type="checkbox" checked={st.shuffle_options} onChange={e => setSt({ shuffle_options: e.target.checked })} /><span>Trộn thứ tự phương án A–D</span></label>
                {st.mode === 'thi' && <label className="kt-switch"><input type="checkbox" checked={st.review} onChange={e => setSt({ review: e.target.checked })} /><span>Cho học sinh xem lại bài và đáp án sau khi nộp</span></label>}
              </div>
            </div>
          ) : (() => {
            const si = sel, s = t.sections[si];
            if (!s) return null;
            const setItem = (i: number, patch: Partial<TestItem>) => setSec(si, { items: s.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
            const moveItem = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= s.items.length) return; const a = [...s.items]; [a[i], a[j]] = [a[j], a[i]]; setSec(si, { items: a }); };
            const changeKind = (kind: TestKind) => {
              if (kind === s.kind) return;
              if (!confirm(`Đổi phần này sang “${KIND_LABEL[kind]}”? Đề và đáp án đầu tiên được giữ, các lựa chọn/thẻ từ sẽ đặt lại.`)) return;
              setSec(si, { kind, items: s.items.map(it => ({ ...blankItem(kind), cue: it.cue, image: it.image, answers: [it.answers[0] || ''] })) });
            };
            return (
              <div className="stack">
                <div className="kt-panel-head">
                  <h2>Phần {si + 1}</h2>
                  <div className="row">
                    <button className="icon-btn" onClick={() => moveSection(si, -1)} disabled={si === 0} aria-label="Đưa phần lên"><Icon name="up" size={16} /></button>
                    <button className="icon-btn" onClick={() => moveSection(si, 1)} disabled={si === t.sections.length - 1} aria-label="Đưa phần xuống"><Icon name="down" size={16} /></button>
                    <button className="btn danger small" onClick={() => delSection(si)}><Icon name="trash" size={14} />Xóa phần</button>
                  </div>
                </div>
                <div className="kt-kinds" role="radiogroup" aria-label="Dạng câu hỏi">
                  {KINDS.map(k => <button key={k} role="radio" aria-checked={s.kind === k} className={s.kind === k ? 'on' : ''} onClick={() => changeKind(k)}>{KIND_LABEL[k]}</button>)}
                </div>
                <p className="muted" style={{ margin: 0 }}>{KIND_HELP[s.kind]}</p>
                <div className="g2">
                  <label className="f">Tên ngắn (hiện ở menu bên trái)<input className="in" value={s.name} maxLength={40} onChange={e => setSec(si, { name: e.target.value })} /></label>
                  <label className="f">Yêu cầu (tiếng Anh)<input className="in" value={s.title} maxLength={120} onChange={e => setSec(si, { title: e.target.value })} placeholder="Choose he, she or it." /></label>
                  <label className="f">Hướng dẫn tiếng Việt<input className="in" value={s.guide} maxLength={300} onChange={e => setSec(si, { guide: e.target.value })} /></label>
                  <label className="f">Ví dụ (không bắt buộc)<input className="in" value={s.example} maxLength={200} onChange={e => setSec(si, { example: e.target.value })} placeholder="Dan → he" /></label>
                </div>

                <div className="kt-sec-pick">
                  <label className="f">Số câu học sinh làm trong phần này<PickInput s={s} onChange={pick => setSec(si, { pick })} /></label>
                  <small className="muted">{pickOf(s) < s.items.length ? `Mỗi học sinh rút ngẫu nhiên ${pickOf(s)} trong ${s.items.length} câu.` : `Học sinh làm hết ${s.items.length} câu.`}</small>
                </div>

                <div className="kt-panel-head" style={{ marginTop: 10 }}>
                  <h3 style={{ margin: 0 }}>Câu hỏi <span className="muted">({s.items.length})</span></h3>
                  <div className="row">
                    <button className={'btn ghost small' + (tool === 'bulk' ? ' on' : '')} onClick={() => setTool(tool === 'bulk' ? '' : 'bulk')} aria-expanded={tool === 'bulk'}><Icon name="wordimp" size={14} />Nhập nhanh nhiều câu</button>
                    {s.kind === 'choose' && <button className={'btn ghost small' + (tool === 'docx' ? ' on' : '')} onClick={() => setTool(tool === 'docx' ? '' : 'docx')} aria-expanded={tool === 'docx'}><Icon name="upload" size={14} />Tải file Word</button>}
                    {s.kind === 'choose' && <button className={'btn ghost small' + (tool === 'bank' ? ' on' : '')} onClick={() => setTool(tool === 'bank' ? '' : 'bank')} aria-expanded={tool === 'bank'}><Icon name="book" size={14} />Lấy từ ngân hàng câu hỏi</button>}
                  </div>
                </div>
                {tool === 'bulk' && <BulkAdd kind={s.kind} onAdd={(items, replace) => { setSec(si, { items: replace ? items : [...s.items.filter(isFilled), ...items] }); setTool(''); setMsg({ text: `Đã thêm ${items.length} câu vào phần ${si + 1} — nhớ bấm Lưu.`, kind: 'ok' }); }} onClose={() => setTool('')} />}
                {tool === 'docx' && s.kind === 'choose' && <DocxImport onClose={() => setTool('')} onAdd={(items, replace, instruction) => {
                  const keepTitle = s.title.trim() && s.title !== blankSection('choose').title;
                  setSec(si, { items: replace ? items : [...s.items.filter(isFilled), ...items], ...(instruction && !keepTitle ? { title: instruction.slice(0, 120) } : {}) });
                  setTool('');
                  const miss = items.filter(it => !it.answers[0]).length;
                  setMsg({ text: `Đã thêm ${items.length} câu từ file Word vào phần ${si + 1}` + (miss ? ` — ${miss} câu chưa có đáp án, bấm chữ cái để chọn` : '') + ' — nhớ bấm Lưu.', kind: miss ? 'err' : 'ok' });
                }} />}
                {tool === 'bank' && <BankImport onAdd={items => { setSec(si, { items: [...s.items.filter(isFilled), ...items] }); setTool(''); setMsg({ text: `Đã thêm ${items.length} câu từ ngân hàng vào phần ${si + 1} — nhớ bấm Lưu.`, kind: 'ok' }); }} onClose={() => setTool('')} />}
                <ol className="kt-items">
                  {s.items.map((it, i) => (
                    <li key={`${si}-${i}-${s.items.length}`} id={`kt-q-${si}-${i}`} className={'kt-item' + (focus === `${si}-${i}` ? ' focus' : '')}>
                      <div className="kt-item-head">
                        <span className="kt-num">{i + 1}</span>
                        <div className="row" style={{ marginLeft: 'auto' }}>
                          <button className="icon-btn" onClick={() => moveItem(i, -1)} disabled={i === 0} aria-label={`Đưa câu ${i + 1} lên`}><Icon name="up" size={15} /></button>
                          <button className="icon-btn" onClick={() => moveItem(i, 1)} disabled={i === s.items.length - 1} aria-label={`Đưa câu ${i + 1} xuống`}><Icon name="down" size={15} /></button>
                          <button className="icon-btn" onClick={() => setSec(si, { items: [...s.items.slice(0, i + 1), structuredClone(it), ...s.items.slice(i + 1)] })} aria-label={`Nhân bản câu ${i + 1}`} title="Nhân bản"><Icon name="copy" size={15} /></button>
                          <button className="icon-btn" onClick={() => setSec(si, { items: s.items.filter((_, j) => j !== i) })} aria-label={`Xóa câu ${i + 1}`} title="Xóa"><Icon name="trash" size={15} /></button>
                        </div>
                      </div>
                      <ItemEditor kind={s.kind} item={it} onChange={p => setItem(i, p)} n={i + 1} />
                    </li>
                  ))}
                </ol>
                <button className="btn ghost" onClick={() => setSec(si, { items: [...s.items, blankItem(s.kind, s.items[s.items.length - 1])] })}><Icon name="plus" size={16} />Thêm câu</button>
              </div>
            );
          })()}
        </section>
        </fieldset>
      </div>
      {dirty && <div className="kt-savebar"><span>Có thay đổi chưa lưu</span>{saveBtn}</div>}
    </main>
  );
}

/** Chọn các lớp được làm bài, lấy từ danh sách lớp ở Ca dạy của giáo viên soạn đề */
function ClassPicker({ owner, value, onChange }: { owner: string; value: string[]; onChange: (v: string[]) => void }) {
  const { data, error } = useLoad(async () => owner
    ? (await must(sb.from('day_lop').select('name,loai,active,sort_order').eq('owner_id', owner).order('sort_order').order('name'))) as Pick<DayLop, 'name' | 'loai' | 'active' | 'sort_order'>[]
    : [], [owner]);
  const on = new Set(value.map(v => v.toLowerCase()));
  const toggle = (n: string) => onChange(on.has(n.toLowerCase()) ? value.filter(v => v.toLowerCase() !== n.toLowerCase()) : [...value, n]);
  const active = (data || []).filter(c => c.active);
  const names = [...new Set(active.map(c => c.name))];
  const gone = value.filter(v => !names.some(n => n.toLowerCase() === v.toLowerCase()));
  return (
    <div className="f kt-classes"><span>Lớp làm bài <small className="muted">(lấy từ lớp ở Ca dạy; học sinh chọn lớp trong danh sách này, chỉ tự gõ tên)</small></span>
      {error ? <small className="muted">Chưa đọc được lớp ở Ca dạy: {error}</small>
        : !data ? <small className="muted">Đang tải lớp…</small>
          : !names.length && !gone.length ? <small className="muted">Chưa có lớp nào ở <Link href="/soan/ca-day">Ca dạy</Link>. Thêm lớp ở đó trước, rồi quay lại chọn.</small>
            : <>
              {LOAIS.map(l => { const cs = active.filter(c => c.loai === l); return cs.length ? (
                <div key={l} className="kt-cls-row"><em>{LOAI_LABEL[l]}</em>
                  {cs.map(c => <button key={c.name} type="button" className={'chip-btn' + (on.has(c.name.toLowerCase()) ? ' on' : '')} aria-pressed={on.has(c.name.toLowerCase())} onClick={() => toggle(c.name)}>{on.has(c.name.toLowerCase()) ? '✓ ' : ''}{c.name}</button>)}
                </div>) : null; })}
              {gone.length > 0 && <div className="kt-cls-row"><em>Không còn ở Ca dạy</em>{gone.map(n => <button key={n} type="button" className="chip-btn on" aria-pressed onClick={() => toggle(n)}>✓ {n}</button>)}</div>}
              <div className="row">
                {names.length > 0 && <button type="button" className="btn ghost small" onClick={() => onChange([...new Set([...value, ...names])])}>Chọn tất cả</button>}
                {value.length > 0 && <button type="button" className="btn ghost small" onClick={() => onChange([])}>Bỏ chọn</button>}
                <small className="muted">{value.length ? `Đã chọn ${value.length} lớp.` : 'Chưa chọn lớp nào: học sinh sẽ tự gõ tên lớp như trước.'}</small>
              </div>
            </>}
    </div>
  );
}

/** Câu đã có nội dung (bỏ câu trống khi thêm câu hàng loạt) */
const isFilled = (it: TestItem) => !!(it.cue.trim() || it.image || it.answers.some(a => a.trim()) || (it.options || []).some(o => o.trim()) || (it.words || []).length);

function PickInput({ s, onChange }: { s: TestSection; onChange: (pick: number | undefined) => void }) {
  return (
    <span className="row kt-pick">
      <input className="in" type="number" min={1} max={s.items.length} step={1} value={s.pick && s.pick < s.items.length ? s.pick : ''} placeholder="tất cả"
        aria-label={`Số câu học sinh làm trong phần “${s.name}”`}
        onChange={e => { const n = Math.floor(Number(e.target.value)); onChange(n > 0 ? n : undefined); }} />
      <span className="muted">/ {s.items.length}</span>
    </span>
  );
}

function ItemEditor({ kind, item, onChange, n }: { kind: TestKind; item: TestItem; onChange: (p: Partial<TestItem>) => void; n: number }) {
  const [img, setImg] = useState(false);
  return (
    <div className="kt-item-body">
      <div className="kt-item-cue">
        {item.image && <img className="kt-item-img" src={item.image} alt="" />}
        <label className="f" style={{ flex: 1 }}>{kind === 'order' ? 'Nhãn (ví dụ: Question / Answer)' : 'Đề'}
          <input className="in" value={item.cue} onChange={e => onChange({ cue: e.target.value })} placeholder={kind === 'choose' ? 'Lily' : kind === 'write' ? 'Grandma / young ✗' : 'Question'} aria-label={`Đề câu ${n}`} />
        </label>
        <button type="button" className={'btn ghost small' + (img ? ' on' : '')} onClick={() => setImg(v => !v)}><Icon name="image" size={14} />{item.image ? 'Đổi ảnh' : 'Thêm ảnh'}</button>
      </div>
      {img && <MediaField kind="image" folder="kiem-tra" value={item.image || ''} onChange={u => onChange({ image: u || undefined })} />}

      {kind === 'write' && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="kt-lbl">Đáp án đúng <small>(thêm dòng nếu có nhiều cách viết đúng)</small></span>
          {item.answers.map((a, j) => (
            <div key={j} className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="in" value={a} onChange={e => onChange({ answers: item.answers.map((x, k) => (k === j ? e.target.value : x)) })} placeholder="Grandma isn’t young." aria-label={`Đáp án ${j + 1} của câu ${n}`} />
              {item.answers.length > 1 && <button className="icon-btn" onClick={() => onChange({ answers: item.answers.filter((_, k) => k !== j) })} aria-label="Bỏ đáp án này"><Icon name="close" size={14} /></button>}
            </div>
          ))}
          <button type="button" className="btn ghost small" style={{ justifySelf: 'start' }} onClick={() => onChange({ answers: [...item.answers, ''] })}><Icon name="plus" size={14} />Thêm cách viết đúng</button>
        </div>
      )}

      {kind === 'choose' && (() => {
        const opts = item.options?.length ? item.options : ['', '', '', ''];
        return (
          <div className="kt-opts">
            <span className="kt-lbl">Lựa chọn <small>(bấm chữ cái để chọn đáp án đúng; để trống ô không dùng)</small></span>
            {[0, 1, 2, 3].map(j => {
              const o = opts[j] || '', right = !!o.trim() && o.trim() === (item.answers[0] || '').trim();
              return (
                <div key={j} className={'kt-opt' + (right ? ' right' : '')}>
                  <button type="button" className="kt-letter" aria-pressed={right} aria-label={`Đáp án đúng là ${LETTERS[j]}`} disabled={!o.trim()} onClick={() => onChange({ answers: [o.trim()] })}>{right ? '✓' : LETTERS[j]}</button>
                  <input className="in" value={o} onChange={e => {
                    const next = [0, 1, 2, 3].map(k => (k === j ? e.target.value : opts[k] || ''));
                    onChange({ options: next, ...(right ? { answers: [e.target.value] } : {}) });
                  }} placeholder={`Lựa chọn ${LETTERS[j]}`} aria-label={`Lựa chọn ${LETTERS[j]} câu ${n}`} />
                </div>
              );
            })}
          </div>
        );
      })()}

      {kind === 'order' && (
        <div className="stack" style={{ gap: 8 }}>
          <label className="f">Câu đúng<input className="in" value={item.answers[0] || ''} onChange={e => onChange({ answers: [e.target.value] })} placeholder="Is Lily short?" /></label>
          <label className="f">Thẻ từ học sinh thấy <small className="muted">(cách nhau bởi dấu /)</small>
            <input className="in" value={(item.words || []).join(' / ')} onChange={e => onChange({ words: e.target.value.split('/').map(w => w.trim()).filter(Boolean) })} placeholder="Lily / Is / short / ?" />
          </label>
          <div className="row">
            <button type="button" className="btn ghost small" disabled={!(item.answers[0] || '').trim()} onClick={() => onChange({ words: scramble(splitSentence(item.answers[0] || '')) })}><Icon name="sparkle" size={14} />Tách và xáo từ câu đúng</button>
            {(item.words || []).length > 0 && <span className="kt-preview">{(item.words || []).map((w, i) => <i key={i}>{w}</i>)}</span>}
          </div>
          {(item.words || []).length > 0 && <small className="muted">Ghép đúng thứ tự sẽ ra: {joinWords(splitSentence(item.answers[0] || ''))}</small>}
        </div>
      )}
    </div>
  );
}
