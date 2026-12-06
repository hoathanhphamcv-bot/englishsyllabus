// Danh mục: lớp học, năm học, chủ đề… (bảng danh_muc_loai + danh_muc, xem supabase/017_danh_muc.sql)
'use client';
import { useEffect, useState } from 'react';
import { sb } from './supabase';

export type DmKind = { kind: string; label: string; icon: string; builtin: boolean; sort_order: number };
export type DmItem = {
  id: number; kind: string; name: string; code: string; grade_id: string | null; parent_id: number | null;
  size: number | null; note: string; sort_order: number; active: boolean; owner_id: string | null; created_at: string; updated_at: string;
};

/** Mã loại danh mục từ tên tiếng Việt: "Phòng học" → "phong_hoc" */
export function kindSlug(label: string) {
  return label.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);
}

/** Tách nội dung dán (mỗi dòng một mục; cột cách nhau bởi Tab hoặc |) */
export function parseRows(text: string) {
  return text.replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean)
    .map(l => l.split(/\t|\|/).map(c => c.trim()));
}

let cache: { at: number; names: string[] } | null = null;
/** Tên các lớp đang dùng (để gợi ý ở ô "Lớp"); lỗi hoặc chưa chạy SQL 017 thì trả danh sách rỗng */
export function useClassNames() {
  const [names, setNames] = useState<string[]>(cache?.names || []);
  useEffect(() => {
    if (cache && Date.now() - cache.at < 60000) return;
    let alive = true;
    sb.from('danh_muc').select('name').eq('kind', 'lop').eq('active', true).order('sort_order').order('name')
      .then(({ data, error }) => {
        if (error || !alive) return;
        const n = (data || []).map(r => (r as { name: string }).name);
        cache = { at: Date.now(), names: n }; setNames(n);
      });
    return () => { alive = false; };
  }, []);
  return names;
}
export const clearClassCache = () => { cache = null; };
