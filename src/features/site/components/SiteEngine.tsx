'use client';

import { useEffect } from 'react';
import { bootSite, type PublicSite } from '../boot';
import type { SitePage } from './SiteChrome';

/** วาดเนื้อหาของหน้าหลังโครงหน้าขึ้นแล้ว (ทำครั้งเดียวต่อการเปิดหน้า) · pub = เว็บสาธารณะ (ข้อมูลจากหลังบ้าน) */
export function SiteEngine({ page, pub }: { page: SitePage; pub?: PublicSite }) {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.pfBooted) return; // React Strict Mode เรียก effect ซ้ำตอน dev
    root.dataset.pfBooted = '1';
    try {
      bootSite(page, pub);
    } finally {
      /* โครงเทา (PageSkeleton) ขึ้นหลัง --skel-delay 300ms · ถ้าขึ้นแล้วค้างอย่างน้อย --skel-min-show 400ms กันกะพริบ
         แล้วเนื้อหาจริงจางเข้า (pf-skwas) · เสร็จเร็วกว่า 300ms = โชว์เนื้อหาเลย ไม่เห็นโครง */
      const t = performance.now();
      const done = () => root.classList.remove('pf-boot');
      if (t < 300 || root.classList.contains('pf-still')) done();
      else { root.classList.add('pf-skwas'); window.setTimeout(done, Math.max(0, 700 - t)); }
    }
  }, [page, pub]);
  return null;
}
