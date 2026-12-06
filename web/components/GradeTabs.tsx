'use client';
import { useEffect, useState } from 'react';
import type { Grade } from '@/lib/types';

/** '' = tất cả khối, 'none' = chưa xếp khối, còn lại là id khối */
export type GradeKey = string;

/** Khối đang chọn, nhớ trên đường dẫn (?khoi=…) để gửi link hoặc tải lại trang vẫn đúng khối */
export function useGradeParam(): [GradeKey, (k: GradeKey) => void] {
  const [k, setK] = useState<GradeKey>('');
  useEffect(() => { setK(new URLSearchParams(location.search).get('khoi') || ''); }, []);
  const set = (v: GradeKey) => {
    setK(v);
    const u = new URL(location.href);
    if (v) u.searchParams.set('khoi', v); else u.searchParams.delete('khoi');
    history.replaceState(history.state, '', u.toString());
  };
  return [k, set];
}

/** Thanh chọn khối lớp: Tất cả · Lớp 6 · Lớp 7 … (kèm số mục), thêm "Chưa xếp khối" nếu có */
export function GradeTabs({ grades, count, value, onChange, label = 'Chọn khối lớp' }: {
  grades: Grade[]; count: (k: GradeKey) => number; value: GradeKey; onChange: (k: GradeKey) => void; label?: string;
}) {
  const none = count('none');
  const tabs: { key: GradeKey; name: string; color?: string; short?: string }[] = [
    { key: '', name: 'Tất cả' },
    ...grades.map(g => ({ key: g.id, name: g.name, color: g.color, short: g.short })),
    ...(none ? [{ key: 'none', name: 'Chưa xếp khối' }] : []),
  ];
  return (
    <nav className="grade-tabs" aria-label={label}>
      {tabs.map(t => (
        <button key={t.key || 'all'} type="button" className={value === t.key ? 'on' : ''} aria-pressed={value === t.key}
          style={t.color ? { ['--gc' as string]: t.color } : undefined} onClick={() => onChange(t.key)}>
          {t.short ? <span className="gt-dot">{t.short}</span> : null}
          {t.name}<small>{count(t.key)}</small>
        </button>
      ))}
    </nav>
  );
}

/** Khóa khối của một mục (theo grade_id) */
export const gradeKeyOf = (gradeId: string | null | undefined, grades: Grade[]) => (gradeId && grades.some(g => g.id === gradeId) ? gradeId : 'none');
