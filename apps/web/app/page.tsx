import Link from 'next/link';
import { APP_NAME } from '@expense-planner/shared';
import { ThemeToggle } from '@/components/theme-toggle';

const FEATURES = [
  { number: '01', title: 'ภาพรวมการเงิน', description: 'เห็นภาพรวมรายรับ รายจ่าย และเงินคงเหลือในที่เดียว', href: '/dashboard', color: 'from-[#365d55] to-[#152d2c]' },
  { number: '02', title: 'รายรับรายจ่าย', description: 'บันทึกทุกความเคลื่อนไหว เพื่อเข้าใจการใช้เงินของคุณ', href: '/transactions/list', color: 'from-[#977359] to-[#473b35]' },
  { number: '03', title: 'วางแผนงบประมาณ', description: 'จัดสรรงบในแบบของคุณ และติดตามได้ทุกเดือน', href: '/planning', color: 'from-[#9aa88a] to-[#405a4f]' },
  { number: '04', title: 'จัดการหนี้', description: 'ติดตามยอดหนี้และวางแผนชำระอย่างเป็นขั้นตอน', href: '/transactions/debts', color: 'from-[#808b9d] to-[#354554]' },
  { number: '05', title: 'แผนการลงทุน', description: 'เก็บทุกแผนลงทุนไว้ด้วยกัน เพื่อมองไปข้างหน้า', href: '/investments', color: 'from-[#b29a7d] to-[#584c43]' },
];

export default function LandingPage() {
  return (
    <div className="app-theme relative min-h-dvh bg-canvas">
      <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 px-5 py-5 text-white sm:px-8 lg:px-12">
        <Link href="/" className="flex min-h-11 items-center gap-2 text-xs font-semibold tracking-wide sm:text-base">
          <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full border border-white/60 text-lg">฿</span>
          {APP_NAME}
        </Link>
        <nav aria-label="เมนูหน้าแนะนำ" className="hidden items-center gap-8 text-sm text-white/90 md:flex">
          <a href="#features" className="flex min-h-11 items-center hover:text-white">ฟีเจอร์</a>
          <a href="#about" className="flex min-h-11 items-center hover:text-white">เกี่ยวกับเรา</a>
        </nav>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3 [&_button]:text-white [&_button:hover]:bg-white/10">
          <ThemeToggle />
          <Link href="/login" className="flex min-h-11 items-center rounded-full border border-white/70 px-4 text-sm font-medium transition-colors hover:bg-white hover:text-[#173b3b]">
            เข้าสู่ระบบ
          </Link>
        </div>
      </header>

      <main>
      <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-[#173b3b] pt-24 text-white">
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="landing-background" x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#254b45" />
              <stop offset=".55" stopColor="#173a37" />
              <stop offset="1" stopColor="#102725" />
            </linearGradient>
            <pattern id="landing-grid" width="72" height="72" patternUnits="userSpaceOnUse">
              <path d="M72 0H0V72" fill="none" stroke="#fff" strokeOpacity=".06" />
            </pattern>
          </defs>
          <path fill="url(#landing-background)" d="M0 0h1440v900H0z" />
          <path fill="url(#landing-grid)" d="M0 0h1440v900H0z" />
          <g opacity=".3">
            <rect x="64" y="214" width="300" height="224" rx="28" fill="#c6d9c2" fillOpacity=".08" stroke="#d7e8d2" strokeOpacity=".5" />
            <path d="M92 375h244M92 333h244M92 291h244" stroke="#fff" strokeOpacity=".2" />
            <path d="m96 361 45-39 40 14 43-59 40 18 68-48" fill="none" stroke="#b9ddbb" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="332" cy="247" r="6" fill="#d9e8bd" />
            <rect x="1055" y="254" width="292" height="252" rx="28" fill="#c6d9c2" fillOpacity=".08" stroke="#d7e8d2" strokeOpacity=".5" />
            <circle cx="1201" cy="376" r="73" fill="none" stroke="#fff" strokeOpacity=".2" strokeWidth="22" />
            <circle cx="1201" cy="376" r="73" fill="none" stroke="#d9e8bd" strokeWidth="22" strokeDasharray="255 460" strokeLinecap="round" transform="rotate(-90 1201 376)" />
            <text x="1201" y="394" textAnchor="middle" fill="#e8efd9" fontSize="55" fontFamily="sans-serif">฿</text>
          </g>
          <g fill="#bed9ba" opacity=".1">
            <rect x="399" y="759" width="70" height="141" rx="12" />
            <rect x="492" y="716" width="70" height="184" rx="12" />
            <rect x="585" y="742" width="70" height="158" rx="12" />
            <rect x="678" y="680" width="70" height="220" rx="12" />
            <rect x="771" y="704" width="70" height="196" rx="12" />
            <rect x="864" y="650" width="70" height="250" rx="12" />
            <rect x="957" y="622" width="70" height="278" rx="12" />
          </g>
        </svg>

        <div className="flex flex-1 flex-col items-center justify-center px-5 pb-20 pt-10 text-center sm:px-8">
          <p className="text-xs font-medium tracking-[0.2em] text-white/90">YOUR PERSONAL MONEY PLANNER</p>
          <h1 className="mt-5 max-w-4xl text-4xl font-semibold leading-[1.2] tracking-tight sm:text-6xl lg:text-7xl">
            เรื่องเงินที่ชัดเจน<br />
            เริ่มต้นได้ทุกวัน
          </h1>
          <p className="mt-6 max-w-xl text-sm leading-7 text-white/90 sm:text-base">
            รวมรายรับ รายจ่าย งบประมาณ หนี้ และแผนลงทุนไว้ในที่เดียว
            เพื่อให้คุณมองเห็นภาพรวมและวางแผนต่อได้ง่ายขึ้น
          </p>
          <Link href="/login" className="mt-8 flex min-h-12 min-w-48 items-center justify-center rounded-full bg-white px-8 text-sm font-semibold text-[#173b3b] transition-colors hover:bg-[#e6eee8]">
            เริ่มต้นใช้งาน <span aria-hidden="true" className="ml-3 text-lg">↗</span>
          </Link>
          <p className="mt-5 max-w-md text-xs leading-5 text-white/90">
            ระบบยังไม่เชื่อมบัญชีจริงและไม่ได้ป้องกันข้อมูล ห้ามใช้รหัสผ่านจริง
          </p>
        </div>
        <a href="#features" className="mx-auto mb-6 flex min-h-11 items-center gap-2 text-xs text-white/90 hover:text-white">
          สำรวจฟีเจอร์ <span aria-hidden="true">↓</span>
        </a>
      </div>

      <section id="features" aria-labelledby="features-heading" className="px-5 py-20 sm:px-8 sm:py-28 lg:px-12">
        <div className="text-center">
          <span className="inline-block rounded-full bg-black/5 px-4 py-2 text-xs font-medium text-muted dark:bg-white/10">ทุกเรื่องเงินในที่เดียว</span>
          <h2 id="features-heading" className="mt-5 text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
            วางแผนการเงิน<br />ในแบบที่เป็นคุณ
          </h2>
        </div>
        <div className="mx-auto mt-12 grid max-w-screen-2xl gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          {FEATURES.map((feature, index) => (
            <article key={feature.number} className={`relative flex min-h-72 flex-col overflow-hidden rounded-3xl bg-gradient-to-br ${feature.color} p-6 text-white ${index === 2 ? 'lg:min-h-[23rem]' : 'lg:min-h-80'}`}>
              <svg aria-hidden="true" className="pointer-events-none absolute right-4 top-4 h-24 w-32 text-white/25" viewBox="0 0 128 96" fill="none">
                <path d="M8 80h112M8 52h112M8 24h112" stroke="currentColor" strokeWidth="1" />
                <path d="m12 70 21-18 19 8 21-30 20 9 23-25" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="116" cy="14" r="4" fill="currentColor" />
              </svg>
              <span className="relative text-xs font-medium tracking-widest text-white/80">{feature.number} / 05</span>
              <div className="relative mt-auto pt-16">
                <h3 className="text-xl font-semibold">{feature.title}</h3>
                <p className="mt-2 min-h-12 text-sm leading-6 text-white/90">{feature.description}</p>
                <Link href={feature.href} aria-label={`ดู${feature.title}`} className="mt-5 flex min-h-11 items-center justify-between rounded-full bg-white px-5 text-sm font-medium text-[#173b3b] transition-colors hover:bg-[#e6eee8]">
                  ดูรายละเอียด <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section id="about" aria-labelledby="about-heading" className="border-t border-border px-5 py-16 sm:px-8 sm:py-24 lg:px-12">
        <div className="mx-auto grid max-w-screen-2xl gap-8 md:grid-cols-2 md:gap-16">
          <div>
            <span className="inline-block rounded-full bg-black/5 px-4 py-2 text-xs font-medium text-muted dark:bg-white/10">เกี่ยวกับเรา</span>
            <h2 id="about-heading" className="mt-5 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">พื้นที่เล็ก ๆ<br />สำหรับทุกเป้าหมาย</h2>
          </div>
          <p className="max-w-xl self-end text-base leading-8 text-muted">
            ไม่ว่าคุณจะเริ่มจากการจดรายจ่าย วางแผนงบประมาณ หรือจัดการหนี้
            เราอยากให้ทุกเรื่องเงินเป็นเรื่องที่เข้าใจง่าย และช่วยให้คุณก้าวต่อไปได้อย่างมั่นใจ
          </p>
        </div>
      </section>
      </main>

      <footer className="flex flex-col gap-2 border-t border-border px-5 py-8 text-xs text-muted sm:flex-row sm:justify-between sm:px-8 lg:px-12">
        <span>{APP_NAME}</span>
        <span>พื้นที่สำหรับวางแผนการเงินของคุณ</span>
      </footer>
    </div>
  );
}
