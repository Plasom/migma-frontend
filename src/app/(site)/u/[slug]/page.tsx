import { preload } from 'react-dom';
import { HomeShell } from '@/features/site/components/HomeShell';
import { SiteEngine } from '@/features/site/components/SiteEngine';
import { heroImages, loadPublished, siteTitle } from '@/lib/published';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const p = await loadPublished((await params).slug);
  /* ให้เบราว์เซอร์เริ่มโหลดรูปจอแรกพร้อม HTML ไม่ต้องรอสคริปต์วาดหน้า (React ใส่ <link rel=preload> ใน <head> ให้) */
  heroImages(p).forEach((src, i) => preload(src, { as: 'image', fetchPriority: i === 0 ? 'high' : 'auto' }));
  return (
    <div className="pg pg-home">
      <HomeShell base={p.base} />
      <title>{siteTitle(p)}</title>
      <SiteEngine page="home" pub={{ base: p.base, data: p.data }} />
    </div>
  );
}
