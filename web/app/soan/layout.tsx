'use client';
import { RequireTeacher } from '@/components/Auth';

/** Khu soạn bài: chỉ giáo viên đã đăng nhập; điều hướng nằm ở menu bên trái (Sidebar) */
export default function SoanLayout({ children }: { children: React.ReactNode }) {
  return <RequireTeacher>{children}</RequireTeacher>;
}
