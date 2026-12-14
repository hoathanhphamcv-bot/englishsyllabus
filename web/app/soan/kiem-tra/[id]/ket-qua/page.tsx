'use client';
import { Fragment, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb, must } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import { fmtDate, fold } from '@/lib/util';
import { countItems, duration, settingsOf, type Attempt, type Test } from '@/lib/kiemtra';
import { Loading, Msg } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { KtHead } from '@/components/KtHead';
import { useMe } from '@/components/Auth';

const secs = (a: Attempt) => ((a.finished_at ? Date.parse(a.finished_at) : Date.parse(a.updated_at)) - Date.parse(a.started_at)) / 1000;

export default function TestResults() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const { data, error, reload } = useLoad(async () => {
    const [test, atts] = await Promise.all([
      must(sb.from('tests').select('*').eq('id', id).maybeSingle()),
      must(sb.from('test_attempts').select('*').eq('test_id', id).order('started_at', { ascending: false }).limit(2000)),
    ]);
    return { test: test as Test | null, atts: atts as Attempt[] };
  }, [id]);
  const [cls, setCls] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | 'done' | 'doing'>('all');
  const [sort, setSort] = useState<'score' | 'time' | 'new' | 'name'>('score');
  const [open, setOpen] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const [msg, setMsg] = useState<{ text: string; kind?: 'ok' | 'err' }>({ text: '' });

  // tự cập nhật mỗi 15 giây khi đang có học sinh làm bài
  useEffect(() => { if (!live) return; const h = setInterval(reload, 15000); return () => clearInterval(h); }, [live, reload]);

  if (error) return <main className="wrap page"><Msg text={error} kind="err" /></main>;
  if (!data) return <main className="wrap page"><Loading /></main>;
  const { test, atts } = data;
  if (!test) return <main className="wrap page"><Msg text="Không tìm thấy bài kiểm tra." kind="err" /><Link className="btn ghost" href="/soan/kiem-tra">Quay lại</Link></main>;

  const total = countItems(test);
  // lớp làm bài đã chọn trong đề (theo thứ tự đã chọn), rồi đến các lớp học sinh tự gõ trước đây
  const listed = settingsOf(test).classes;
  const typed = [...new Set(atts.map(a => a.classroom.trim()))].filter(c => !listed.some(l => l.toLowerCase() === c.toLowerCase())).sort((a, b) => a.localeCompare(b, 'vi'));
  const classes = [...listed, ...typed];
  const sameCls = (a: Attempt, c: string) => a.classroom.trim().toLowerCase() === c.toLowerCase();
  const rows = atts.filter(a => (!cls || sameCls(a, cls)) && (!q || fold(a.name).includes(fold(q)))
    && (status === 'all' || (status === 'done') === !!a.finished_at));
  const pct = (a: Attempt) => (a.max_score ? (a.score || 0) / a.max_score : 0);
  rows.sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name, 'vi')
    : sort === 'new' ? Date.parse(b.started_at) - Date.parse(a.started_at)
      : sort === 'time' ? (+!a.finished_at - +!b.finished_at) || secs(a) - secs(b)
        : (+!a.finished_at - +!b.finished_at) || pct(b) - pct(a) || secs(a) - secs(b));
  const done = rows.filter(a => a.finished_at);
  const avg = done.length ? done.reduce((n, a) => n + pct(a), 0) / done.length : 0;
  const best = done.length ? Math.max(...done.map(pct)) : 0;
  const avgTime = done.length ? done.reduce((n, a) => n + secs(a), 0) / done.length : null;

  // câu sai nhiều nhất (tính trên bài đã nộp)
  const missMap = new Map<string, { cue: string; expect: string; miss: number; seen: number }>();
  done.forEach(a => (a.answers || []).forEach(r => {
    const m = missMap.get(r.k) || { cue: r.cue, expect: r.expect, miss: 0, seen: 0 };
    m.seen++; if (r.first === false) m.miss++;
    missMap.set(r.k, m);
  }));
  for (const [k, m] of missMap) if (!m.miss) missMap.delete(k);
  const hard = [...missMap.entries()].sort((a, b) => b[1].miss - a[1].miss).slice(0, 5);

  // thống kê theo lớp (mọi lượt làm, không theo bộ lọc tên/trạng thái)
  const byClass = classes.map(c => {
    const all = atts.filter(a => sameCls(a, c)), fin = all.filter(a => a.finished_at);
    const ps = fin.map(pct);
    return {
      c, typed: !listed.includes(c), done: fin.length, doing: all.length - fin.length,
      kids: new Set(fin.map(a => fold(a.name.trim()))).size,
      avg: ps.length ? ps.reduce((n, p) => n + p, 0) / ps.length : null,
      max: ps.length ? Math.max(...ps) : null, min: ps.length ? Math.min(...ps) : null,
      under: ps.filter(p => p < 0.5).length,
      time: fin.length ? fin.reduce((n, a) => n + secs(a), 0) / fin.length : null,
    };
  });
  const P = (x: number | null) => (x === null ? '—' : Math.round(x * 100) + '%');

  const del = async (a: Attempt) => {
    if (!confirm(`Xóa lượt làm của ${a.name} (${a.classroom})?`)) return;
    const { error: e } = await sb.from('test_attempts').delete().eq('id', a.id);
    setMsg(e ? { text: e.message, kind: 'err' } : { text: 'Đã xóa lượt làm.', kind: 'ok' }); reload();
  };
  const csv = () => {
    const esc = (v: unknown) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const head = ['Tên', 'Lớp', 'Trạng thái', 'Điểm', 'Tối đa', 'Phần trăm', 'Thời gian (giây)', 'Bắt đầu', 'Nộp lúc', 'Câu sai lần đầu'];
    const lines = rows.map(a => [a.name, a.classroom, a.finished_at ? 'Đã nộp' : 'Đang làm', a.score ?? '', a.max_score ?? total,
      a.max_score ? Math.round(pct(a) * 100) + '%' : '', Math.round(secs(a)), fmtDate(a.started_at), a.finished_at ? fmtDate(a.finished_at) : '',
      (a.answers || []).filter(r => r.first === false).map(r => r.cue).join(' | ')].map(esc).join(','));
    const sum = cls ? [] : ['', 'Thống kê theo lớp', ['Lớp', 'Số em đã nộp', 'Lượt đã nộp', 'Đang làm', 'Điểm TB', 'Cao nhất', 'Thấp nhất', 'Dưới 50%', 'Thời gian TB (giây)'].join(','),
      ...byClass.map(b => [b.c, b.kids, b.done, b.doing, P(b.avg), P(b.max), P(b.min), b.under, b.time === null ? '' : Math.round(b.time)].map(esc).join(','))];
    const blob = new Blob(['﻿' + [head.join(','), ...lines, ...sum].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob), el = document.createElement('a');
    el.href = url; el.download = `ket-qua-${test.id}${cls ? '-' + cls : ''}.csv`; el.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <main className="wrap page stack">
      <KtHead test={test} tab="kq" right={<>
        <label className="kt-switch small"><input type="checkbox" checked={live} onChange={e => setLive(e.target.checked)} /><span>Tự cập nhật</span></label>
        <button className="btn ghost small" onClick={reload}><Icon name="reset" size={15} />Tải lại</button>
        <button className="btn small" onClick={csv} disabled={!rows.length}><Icon name="print" size={15} />Xuất Excel (CSV)</button>
      </>} />
      <Msg text={msg.text} kind={msg.kind} />

      <div className="kt-stats">
        <div><b>{done.length}</b><span>Đã nộp</span></div>
        <div><b>{rows.length - done.length}</b><span>Đang làm</span></div>
        <div><b>{done.length ? Math.round(avg * 100) + '%' : '—'}</b><span>Điểm trung bình</span></div>
        <div><b>{done.length ? Math.round(best * 100) + '%' : '—'}</b><span>Cao nhất</span></div>
        <div><b>{avgTime === null ? '—' : duration(avgTime)}</b><span>Thời gian TB</span></div>
      </div>

      {classes.length > 0 && (
        <div className="card kt-bycls" style={{ padding: 0, overflow: 'auto' }}>
          <h3>Thống kê theo lớp <small className="muted">· bấm vào lớp để xem danh sách học sinh của lớp đó</small></h3>
          <table className="t">
            <thead><tr><th>Lớp</th><th className="n">Số em đã nộp</th><th className="n">Đang làm</th><th className="n">Điểm TB</th><th className="n">Cao nhất</th><th className="n">Thấp nhất</th><th className="n">Dưới 50%</th><th className="n">Thời gian TB</th></tr></thead>
            <tbody>
              {byClass.map(b => (
                <tr key={b.c} className={'kt-row' + (cls === b.c ? ' open' : '')} onClick={() => setCls(cls === b.c ? '' : b.c)}>
                  <td><b>{b.c}</b>{b.typed && <small className="muted"> (học sinh tự gõ)</small>}</td>
                  <td className="n">{b.done || b.doing ? <>{b.kids}{b.done > b.kids && <small className="muted"> ({b.done} lượt)</small>}</> : <span className="muted">chưa có em nào</span>}</td>
                  <td className="n">{b.doing || ''}</td>
                  <td className="n"><b>{P(b.avg)}</b></td><td className="n">{P(b.max)}</td><td className="n">{P(b.min)}</td>
                  <td className="n">{b.done ? b.under : ''}</td>
                  <td className="n">{b.time === null ? '—' : duration(b.time)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card kt-filters">
        <label className="f">Lớp<select className="in" value={cls} onChange={e => setCls(e.target.value)}><option value="">Tất cả lớp</option>{classes.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="f">Tìm tên<input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Gõ tên học sinh" /></label>
        <label className="f">Trạng thái<select className="in" value={status} onChange={e => setStatus(e.target.value as typeof status)}><option value="all">Tất cả</option><option value="done">Đã nộp</option><option value="doing">Đang làm</option></select></label>
        <label className="f">Sắp xếp<select className="in" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="score">Điểm cao trước</option><option value="time">Làm nhanh trước</option><option value="new">Mới nhất</option><option value="name">Theo tên</option></select></label>
      </div>

      {hard.length > 0 && (
        <div className="card kt-hard">
          <h3>Câu học sinh hay sai lần đầu</h3>
          <ol>{hard.map(([k, m]) => {
            const [si, qi] = k.split('-').map(Number);
            const still = test.sections[si]?.items[qi];
            return (
              <li key={k}><b>{m.cue}</b> → {m.expect} <span className="chip warn">{m.miss}/{m.seen} em sai</span>
                {still && me?.canEdit(test.owner_id) && <Link className="btn ghost small" href={`/soan/kiem-tra/${test.id}?s=${si}&q=${qi}`}><Icon name="edit" size={13} />Sửa câu</Link>}
              </li>
            );
          })}</ol>
        </div>
      )}

      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t kt-results">
          <thead><tr><th>#</th><th>Học sinh</th><th>Lớp</th><th>Trạng thái</th><th>Điểm</th><th>Thời gian</th><th>Bắt đầu</th><th aria-label="Thao tác" /></tr></thead>
          <tbody>
            {rows.map((a, i) => {
              const answered = (a.answers || []).filter(r => r.ok).length;
              const isOpen = open === a.id;
              return (
                <Fragment key={a.id}>
                  <tr className={'kt-row' + (isOpen ? ' open' : '')} onClick={() => setOpen(isOpen ? null : a.id)}>
                    <td>{i + 1}</td>
                    <td><button className="kt-name" aria-expanded={isOpen}>{a.name}<Icon name={isOpen ? 'up' : 'down'} size={14} /></button></td>
                    <td>{a.classroom}</td>
                    <td>{a.finished_at ? <span className="chip ok">Đã nộp</span> : <span className="chip warn">Đang làm {answered}/{a.max_score || total}</span>}</td>
                    <td>{a.score === null ? '—' : <span className="kt-scorecell"><b>{a.score}/{a.max_score}</b><i style={{ width: `${Math.round(pct(a) * 100)}%` }} /></span>}</td>
                    <td>{duration(secs(a))}</td>
                    <td>{fmtDate(a.started_at)}</td>
                    <td>{me?.canEdit(test.owner_id) && <button className="icon-btn" onClick={e => { e.stopPropagation(); del(a); }} aria-label={`Xóa lượt làm của ${a.name}`}><Icon name="trash" size={15} /></button>}</td>
                  </tr>
                  {isOpen && (
                    <tr className="kt-detail"><td colSpan={8}>
                      {!(a.answers || []).length ? <p className="muted">Em chưa trả lời câu nào.</p> : (
                        <table className="t">
                          <thead><tr><th>Câu</th><th>Đề</th><th>Đáp án</th><th>Em trả lời</th><th>Lần đầu</th></tr></thead>
                          <tbody>{a.answers.map(r => {
                            const [s, n] = r.k.split('-').map(Number);
                            return (
                              <tr key={r.k} className={r.first === false ? 'bad' : ''}>
                                <td>P{s + 1}·{n + 1}</td><td>{r.cue}</td><td>{r.expect}</td><td>{r.value || <span className="muted">—</span>}{r.miss && <small className="kt-miss">Lần đầu: {r.miss}</small>}</td>
                                <td>{r.first === null ? <span className="muted">chưa làm</span> : r.first ? <span className="chip ok">✓ Đúng</span> : <span className="chip warn">✗ Sai</span>}</td>
                              </tr>
                            );
                          })}</tbody>
                        </table>
                      )}
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
            {!rows.length && <tr><td colSpan={8} className="muted">Chưa có học sinh nào làm bài{cls ? ` ở lớp ${cls}` : ''}. Gửi link ở trên cho học sinh nhé.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
