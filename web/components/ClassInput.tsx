'use client';
import { useId } from 'react';
import { useClassNames } from '@/lib/danhmuc';

/** Ô nhập "Lớp" có gợi ý từ Danh mục → Lớp học (vẫn gõ tự do được) */
export function ClassInput(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'list'>) {
  const names = useClassNames();
  const id = useId();
  return (
    <>
      <input {...props} list={names.length ? id : undefined} autoComplete="off" />
      {names.length > 0 && <datalist id={id}>{names.map(n => <option key={n} value={n} />)}</datalist>}
    </>
  );
}
