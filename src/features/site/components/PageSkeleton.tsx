/** โครงเทาระหว่างหน้าเว็บพอร์ตรอ engine วาดเนื้อหา (design system: skeleton-empty)
 *  แสดงเฉพาะตอน html.pf-boot และเกิน --skel-delay (300ms) · พื้นเทานิ่ง ไม่มีแสงวิ่ง · ขนาดใกล้ของจริงเพื่อไม่ให้หน้ากระโดด
 *  เวลาค้างขั้นต่ำและการจางเข้าของเนื้อหาจริงอยู่ที่ SiteEngine */
export function PageSkeleton({ page }: { page: 'home' | 'work' }) {
  const cards = Array.from({ length: page === 'home' ? 3 : 6 }, (_, i) => (
    <div className="pf-sk-card" key={i}>
      <span className="pf-sk-im" />
      <span className="pf-sk-ln" style={{ width: ['72%', '58%', '80%', '64%', '70%', '52%'][i] }} />
      <span className="pf-sk-ln sm" style={{ width: ['40%', '48%', '36%', '44%', '38%', '46%'][i] }} />
    </div>
  ));
  return (
    <div className={`pf-sk pf-sk-${page} wrap`} aria-hidden="true">
      {page === 'home' ? (
        <>
          <span className="pf-sk-av" />
          <span className="pf-sk-ln xl" style={{ width: '55%' }} />
          <span className="pf-sk-ln sm" style={{ width: '35%' }} />
          <span className="pf-sk-ln lg" style={{ width: '90%' }} />
          <span className="pf-sk-ln lg" style={{ width: '75%' }} />
          <span className="pf-sk-row"><span className="pf-sk-pill" /><span className="pf-sk-pill soft" /></span>
          <span className="pf-sk-ln sm pf-sk-sec" style={{ width: '18%' }} />
        </>
      ) : (
        <>
          <span className="pf-sk-ln sm" style={{ width: '14%' }} />
          <span className="pf-sk-ln xl" style={{ width: '45%' }} />
          <span className="pf-sk-row"><span className="pf-sk-pill grow" /><span className="pf-sk-pill soft" /></span>
        </>
      )}
      <div className="pf-sk-grid">{cards}</div>
    </div>
  );
}
