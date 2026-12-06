// Kept apart from PublicPage so the app's first load can tell a public path from an app path without pulling the pages in.
export type PublicPageKind = 'about' | 'privacy' | 'terms' | 'convert' | 'author';

export function publicPageFromPath(path: string): PublicPageKind | null {
  const normalized = path.replace(/\/+$/, '') || '/';
  if (normalized === '/gioi-thieu') return 'about';
  if (normalized === '/chinh-sach-quyen-rieng-tu') return 'privacy';
  if (normalized === '/dieu-khoan') return 'terms';
  if (normalized === '/quy-doi-diem') return 'convert';
  if (normalized === '/tac-gia') return 'author';
  return null;
}
