/** Lấy link nhúng Wordwall từ mã nhúng (<iframe src=...>) hoặc link dạng wordwall.net/.../embed/...
 *  Link trang hoạt động (wordwall.net/resource/...) không nhúng được trực tiếp: trả về null kèm lý do. */
export function wordwallEmbed(input: string): { url: string | null; reason?: string } {
  const s = (input || '').trim();
  if (!s) return { url: null, reason: 'Chưa dán link.' };
  const src = s.match(/src\s*=\s*["']([^"']+)["']/i)?.[1] || s;
  let u: URL;
  try { u = new URL(src.replace(/&amp;/g, '&')); } catch { return { url: null, reason: 'Không đọc được link. Dán nguyên mã nhúng (bắt đầu bằng <iframe…) hoặc link có chữ /embed/.' }; }
  if (u.protocol !== 'https:' || !/(^|\.)wordwall\.net$/i.test(u.hostname)) return { url: null, reason: 'Chỉ nhận link của wordwall.net.' };
  if (/\/embed\//.test(u.pathname)) return { url: u.toString() };
  if (/\/(resource|play)\//.test(u.pathname)) return { url: null, reason: 'Đây là link trang hoạt động. Trên Wordwall bấm Share (Chia sẻ) → biểu tượng </> (Embed) → chọn IFrame → Copy, rồi dán mã đó vào đây.' };
  return { url: null, reason: 'Link này không phải link nhúng của Wordwall.' };
}
export const isWordwall = (url?: string) => !!url && /^https:\/\/([a-z0-9-]+\.)*wordwall\.net\//i.test(url);
