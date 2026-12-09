/* ไอคอน Material Symbols Rounded (variable font: opsz · wght · FILL · GRAD)
   lite = หน้าเว็บพอร์ต: ล็อก opsz 24 · wght 400 · GRAD 0 เหลือแกน FILL อย่างเดียว ไฟล์ ~545 KB แทน ~5.4 MB (PageSpeed ธ.ค. 2026)
   ไอคอนที่ตั้ง wght/opsz อื่นจะได้ค่ากลางแทน ต่างกันแทบมองไม่เห็น · หลังบ้าน/บัญชียังใช้ครบทุกแกน */
const FULL = 'opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200';
const LITE = 'opsz,wght,FILL,GRAD@24,400,0..1,0';
export function IconFont({ lite = false }: { lite?: boolean }) {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      {/* eslint-disable-next-line @next/next/no-page-custom-font, @next/next/google-font-display -- ไอคอนต้องรอฟอนต์ (block) ไม่ให้เห็นชื่อไอคอนเป็นตัวหนังสือ */}
      <link href={`https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:${lite ? LITE : FULL}&display=block`} rel="stylesheet" />
    </>
  );
}
