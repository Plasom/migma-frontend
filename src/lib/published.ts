/**
 * อ่านเว็บพอร์ตที่เผยแพร่แล้วจากหลังบ้าน (ฝั่ง server · ใช้ใน /u/[slug])
 * GET <API_ORIGIN>/api/v1/sites/<slug> · ไม่มี = 404
 */
import { notFound } from 'next/navigation';
import type { Portfolio } from '@/lib/portfolio/types';
import { publicBase } from '@/lib/routes';

const API_ORIGIN = (process.env.API_ORIGIN || 'http://localhost:8080').replace(/\/$/, '');

export interface Published {
  slug: string;
  name: string;
  base: string;
  data: Portfolio;
}

export async function loadPublished(slug: string): Promise<Published> {
  // ไม่ cache ฝั่ง Next: กดเผยแพร่แล้วต้องเห็นฉบับใหม่ทันที (หลังบ้านมี ETag + Cache-Control ให้ CDN อยู่แล้ว)
  const res = await fetch(`${API_ORIGIN}/api/v1/sites/${encodeURIComponent(slug)}`, { cache: 'no-store' });
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`load site ${slug}: ${res.status}`);
  const r = (await res.json()) as { slug: string; name: string; data: Portfolio };
  return { slug: r.slug, name: r.name, base: publicBase(r.slug), data: r.data };
}

/** ชื่อบนแท็บ: ชื่อเว็บที่ตั้ง · ไม่มี = ชื่อบนโปรไฟล์ · ไม่มี = ชื่อบัญชี */
export function siteTitle(p: Published): string {
  const d = p.data as { site?: { name?: string }; profile?: { name?: string } };
  return d.site?.name || d.profile?.name || p.name || p.slug;
}

/**
 * รูปที่ควรเริ่มโหลดตั้งแต่ได้รับหน้า (ก่อนสคริปต์วาดหน้า) · เรียงความสำคัญ
 * - ม่านเปิด (site.intro = 'stage'): ปกย่อของงานในวง (ปักหมุดก่อน สูงสุด 5)
 * - ปกการ์ดงานใบแรกในหน้าแรก (ภาพใหญ่สุดในจอแรก = LCP)
 */
export function heroImages(p: Published): string[] {
  const works = (p.data.works || []).filter((w) => w && w.cover && !(w as { hidden?: boolean }).hidden);
  const first = works.find((w) => w.pinned) || works[0];
  const out: string[] = [];
  if ((p.data.site as { intro?: string } | undefined)?.intro === 'stage') {
    const pick = works.filter((w) => w.pinned).slice(0, 5);
    if (pick.length < 3) works.forEach((w) => { if (pick.length < 5 && pick.indexOf(w) < 0) pick.push(w); });
    pick.forEach((w) => { const t = w.thumb; if (t && t.src && t.of === w.cover) out.push(t.src); });
  }
  if (first && first.cover) out.push(first.cover);
  return out.filter((u, i) => /^https:\/\//.test(u) && out.indexOf(u) === i).slice(0, 6);
}
