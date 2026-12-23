import Link from 'next/link';
import { APP_NAME } from '@expense-planner/shared';
import { ThemeToggle } from '@/components/theme-toggle';

const FEATURES = [
  { number: '01', title: 'เห็นรายรับรายจ่าย', description: 'บันทึกและติดตามรายการ เพื่อเห็นภาพรวมการเงินของคุณ' },
  { number: '02', title: 'วางแผนได้ทุกเดือน', description: 'ตั้งงบตามหมวดหมู่ และดูเงินคงเหลือในแต่ละเดือน' },
  { number: '03', title: 'จัดการหนี้และการลงทุน', description: 'ติดตามค่างวด แผนลงทุน และรายการประจำในที่เดียว' },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 font-semibold">
          <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">฿</span>
          {APP_NAME}
        </Link>
        <nav aria-label="เมนูหน้าแนะนำ" className="flex items-center gap-2 sm:gap-4">
          <ThemeToggle />
          <Link href="/login" className="flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10">
            เข้าสู่ระบบ
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-12 sm:px-8 sm:pb-24 sm:pt-20 lg:grid-cols-2 lg:gap-20">
          <div className="flex flex-col items-start">
            <span className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted">
              พื้นที่เล็ก ๆ สำหรับวางแผนการเงิน
            </span>
            <h1 className="mt-6 max-w-xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              เรื่องเงินที่ชัดเจน<br />
              เริ่มต้นได้ทุกวัน
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-muted sm:text-lg">
              รวมรายรับ รายจ่าย งบประมาณ หนี้ และแผนลงทุนไว้ในที่เดียว
              เพื่อให้คุณมองเห็นภาพรวมและวางแผนต่อได้ง่ายขึ้น
            </p>
            <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link href="/login" className="flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:opacity-90">
                เริ่มต้นใช้งาน
              </Link>
              <Link href="/dashboard" className="flex min-h-12 items-center justify-center rounded-full border border-border px-6 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10">
                ดูตัวอย่างแอป
              </Link>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-muted">
              เวอร์ชันสาธิต ยังไม่เชื่อมบัญชีจริงและไม่ได้ป้องกันข้อมูล
            </p>
          </div>

          <div className="rounded-[2rem] border border-border bg-black/[0.03] p-4 dark:bg-white/[0.04] sm:p-6">
            <div className="rounded-3xl border border-border bg-surface p-5 shadow-sm sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-muted">ตัวอย่างหน้าภาพรวม</p>
                  <p className="mt-2 text-sm">เงินคงเหลือจากรายการ</p>
                  <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">฿16,000.00</p>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                  ตัวอย่าง
                </span>
              </div>
              <div aria-hidden="true" className="mt-8 flex h-28 items-end gap-2 border-b border-border">
                {[32, 54, 42, 70, 59, 83, 68, 96, 75, 100, 84, 92].map((height, index) => (
                  <span key={index} className="flex-1 rounded-t-md bg-emerald-500/60 dark:bg-emerald-400/60" style={{ height: `${height}%` }} />
                ))}
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-black/[0.03] p-4 dark:bg-white/[0.05]">
                  <dt className="text-xs text-muted">รายรับ</dt>
                  <dd className="mt-1 font-semibold tabular-nums">฿48,000</dd>
                </div>
                <div className="rounded-2xl bg-black/[0.03] p-4 dark:bg-white/[0.05]">
                  <dt className="text-xs text-muted">รายจ่าย</dt>
                  <dd className="mt-1 font-semibold tabular-nums">฿32,000</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        <section aria-labelledby="features-heading" className="border-t border-border bg-black/[0.02] px-5 py-16 dark:bg-white/[0.02] sm:px-8">
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-medium uppercase tracking-widest text-muted">Your money, in focus</p>
            <h2 id="features-heading" className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
              วางแผนในแบบที่เป็นคุณ
            </h2>
            <div className="mt-8 grid gap-3 md:grid-cols-3">
              {FEATURES.map((feature) => (
                <article key={feature.number} className="rounded-2xl border border-border bg-surface p-6">
                  <span className="text-xs font-medium text-muted">{feature.number}</span>
                  <h3 className="mt-5 font-semibold">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">{feature.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-xs text-muted sm:flex-row sm:justify-between sm:px-8">
        <span>{APP_NAME}</span>
        <span>เวอร์ชันสาธิตสำหรับวางแผนการเงิน</span>
      </footer>
    </div>
  );
}
