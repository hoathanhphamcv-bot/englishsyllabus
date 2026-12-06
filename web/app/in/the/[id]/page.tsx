'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb, must, configured } from '@/lib/supabase';
import { useLoad } from '@/lib/useLoad';
import type { Grade, Lesson, Vocab } from '@/lib/types';
import { Icon } from '@/components/Icon';
import { NotConfigured } from '@/components/ui';

const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** In thẻ từ để cắt: mặt trước (từ, phiên âm, ảnh); mặt sau (nghĩa, ví dụ) đảo cột để in hai mặt khớp nhau */
export default function PrintCards() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useLoad(async () => {
    const lesson = await must(sb.from('lessons').select('*').eq('id', id).maybeSingle()) as Lesson | null;
    if (!lesson) return null;
    const [grade, vocab] = await Promise.all([
      lesson.grade_id ? must(sb.from('grades').select('*').eq('id', lesson.grade_id).maybeSingle()) : Promise.resolve(null),
      must(sb.from('vocab_items').select('*').eq('lesson_id', id).order('position').order('id')),
    ]);
    return { lesson, grade: grade as Grade | null, vocab: vocab as Vocab[] };
  }, [id]);
  const [per, setPer] = useState(8);
  const [back, setBack] = useState(true);
  const [ipa, setIpa] = useState(true);

  if (!configured) return <main className="wrap page"><NotConfigured /></main>;
  if (error) return <main className="wrap page"><p className="empty">{error}</p></main>;
  if (data === null) return <main className="wrap page"><p className="empty">Không tìm thấy bài này.</p></main>;
  if (!data) return <main className="wrap page"><p className="muted">Đang tải từ vựng…</p></main>;
  const { lesson, vocab } = data;
  const pages = chunk(vocab, per);
  const cols = per === 8 ? 2 : 1;
  // Mặt sau: đảo thứ tự trong từng hàng để khi in hai mặt (lật cạnh dài) nghĩa nằm đúng sau từ
  const mirror = (p: Vocab[]) => chunk(p, cols).flatMap(r => [...r, ...Array(cols - r.length).fill(null)].reverse());

  return (
    <>
      <div className="print-ui">
        <div className="wrap">
          <div className="row between"><div className="row"><Link className="btn ghost small" href={`/b/${lesson.id}`}>← Về bài</Link><h2 style={{ margin: 0 }}>In thẻ từ · Unit {lesson.unit}</h2></div>
            <button className="btn" onClick={() => window.print()} disabled={!vocab.length}><Icon name="print" size={18} />In / Lưu PDF</button></div>
          <div className="opts">
            <label className="f">Cỡ thẻ<select className="in" value={per} onChange={e => setPer(+e.target.value)}><option value={8}>8 thẻ / trang</option><option value={4}>4 thẻ to / trang</option></select></label>
            <label className="chk"><input type="checkbox" checked={ipa} onChange={e => setIpa(e.target.checked)} />Hiện phiên âm</label>
            <label className="chk"><input type="checkbox" checked={back} onChange={e => setBack(e.target.checked)} />In mặt sau (nghĩa + ví dụ)</label>
          </div>
          <span className="small muted">{vocab.length} từ · {pages.length} trang mặt trước{back ? ` + ${pages.length} trang mặt sau (in hai mặt, lật theo cạnh dài)` : ''}.</span>
        </div>
      </div>
      <div className="papers">
        {!vocab.length && <p className="empty no-print">Bài này chưa có từ vựng.</p>}
        {pages.map((p, i) => [
          <article key={'f' + i} className="paper" style={{ padding: '14mm' }}>
            <div className={'cards' + (per === 4 ? ' four' : '')}>{p.map(v => <div key={v.id} className="cd">
              {v.image_url && <img src={v.image_url} alt="" />}
              <div className="w">{v.word}</div>
              {ipa && (v.ipa || v.pos) && <div className="i">{v.pos && <i>{v.pos} </i>}{v.ipa}</div>}
            </div>)}</div>
          </article>,
          back && <article key={'b' + i} className="paper" style={{ padding: '14mm' }}>
            <div className={'cards' + (per === 4 ? ' four' : '')}>{mirror(p).map((v, k) => <div key={k} className="cd">
              {v && <><div className="m">{v.meaning_vi}</div>{v.example && <div className="e">{v.example}</div>}</>}
            </div>)}</div>
          </article>,
        ])}
      </div>
    </>
  );
}
