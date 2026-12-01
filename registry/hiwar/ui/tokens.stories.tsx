import type { Meta, StoryObj } from '@storybook/nextjs-vite';

/**
 * Design tokens (docs/DESIGN.md). Each swatch carries the expected light/dark value
 * from the Figma file, so e2e/storybook/tokens.spec.ts can compare it with what the
 * CSS actually computes. Switch Theme in the toolbar to see the dark values.
 */
const tokens = [
  { css: '--background', figma: 'bg/canvas', light: '#f7f5f1', dark: '#131312' },
  { css: '--card', figma: 'bg/surface', light: '#ffffff', dark: '#1c1b19' },
  { css: '--muted', figma: 'bg/muted', light: '#f0ede7', dark: '#262522' },
  { css: '--code', figma: 'bg/code', light: '#f4f2ed', dark: '#0e0e0d' },
  { css: '--border', figma: 'border/default', light: '#e4dfd6', dark: '#34322e' },
  { css: '--input', figma: 'border/strong', light: '#8f887c', dark: '#756e62' },
  { css: '--foreground', figma: 'text/primary', light: '#1b1a17', dark: '#f2efea' },
  { css: '--muted-foreground', figma: 'text/secondary', light: '#5e584f', dark: '#a9a397' },
  { css: '--code-foreground', figma: 'text/code', light: '#2a2722', dark: '#e6e1d8' },
  { css: '--primary', figma: 'accent/default', light: '#0e6b63', dark: '#5bbdb2' },
  { css: '--primary-foreground', figma: 'accent/on', light: '#ffffff', dark: '#0a1f1c' },
  { css: '--accent', figma: 'accent/soft', light: '#e2f0ee', dark: '#1a3330' },
  { css: '--accent-foreground', figma: 'accent/text', light: '#0b5a53', dark: '#7fd0c6' },
  { css: '--warning', figma: 'warning/default', light: '#9a5b07', dark: '#f2ae57' },
  { css: '--warning-soft', figma: 'warning/soft', light: '#fcf1df', dark: '#37290f' },
  { css: '--destructive', figma: 'danger/default', light: '#b42318', dark: '#f4877c' },
  { css: '--destructive-soft', figma: 'danger/soft', light: '#fcebe8', dark: '#3b1d1a' },
  { css: '--success', figma: 'success/default', light: '#1b7346', dark: '#6ccb95' },
  { css: '--success-soft', figma: 'success/soft', light: '#e6f3eb', dark: '#17301f' },
] as const;

function Swatches() {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Colour tokens</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {tokens.map((t) => (
          <li key={t.css} className="rounded-lg border bg-card p-3">
            <div
              data-token={t.css}
              data-light={t.light}
              data-dark={t.dark}
              className="h-10 rounded-md border"
              style={{ background: `var(${t.css})` }}
            />
            <p className="mt-2 font-mono text-xs" dir="ltr">{t.css}</p>
            <p className="font-mono text-xs text-muted-foreground" dir="ltr">
              {t.figma} · {t.light} · {t.dark}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Real text-on-colour pairs used by the components, so axe has something to check. */
function Pairs() {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Text on colour</h2>
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">موافقة · Approve</span>
        <span className="rounded-lg border border-input bg-card px-4 py-2 text-sm font-medium">رفض · Reject</span>
        <span className="rounded-full bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">جارٍ التنفيذ · Running</span>
        <span className="rounded-full bg-success-soft px-2 py-1 text-xs font-medium text-success">اكتمل · Done</span>
        <span className="rounded-full bg-destructive-soft px-2 py-1 text-xs font-medium text-destructive">فشل · Failed</span>
        <span className="rounded-md bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">مطلوب موافقتك · Approval needed</span>
        <span className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">نص ثانوي · Secondary text</span>
      </div>
    </section>
  );
}

function Type() {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Type</h2>
      <p dir="auto" className="text-[22px] leading-8 font-semibold">عنوان الإجابة · Answer title</p>
      <p lang="ar" dir="rtl" className="text-base">
        تعمل دالة التنظيف قبل إعادة تشغيل التأثير وعند إزالة المكوّن، مثل clearInterval في React.
      </p>
      <p lang="en" dir="ltr" className="text-[15px] leading-6">
        The cleanup runs before the effect re-runs and when the component unmounts.
      </p>
      <p dir="auto" className="text-[13px] leading-5 font-medium">المدخلات · Input</p>
      <p dir="auto" className="text-xs text-muted-foreground">اضغط Enter للإرسال · Shift+Enter لسطر جديد</p>
      <pre dir="ltr" className="rounded-lg bg-code p-3 font-mono text-[13px] leading-[21px] text-code-foreground">
        {'const id = setInterval(tick, 1000); // مؤقت كل ثانية\nreturn () => clearInterval(id);'}
      </pre>
    </section>
  );
}

function Radii() {
  const radii = [
    ['sm · 6', 'rounded-sm'],
    ['md · 10', 'rounded-lg'],
    ['lg · 14', 'rounded-xl'],
    ['xl · 20', 'rounded-2xl'],
  ] as const;
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Radius</h2>
      <div className="flex flex-wrap gap-4">
        {radii.map(([label, cls]) => (
          <div key={cls} className="text-center">
            <div className={`size-16 border-2 border-primary bg-accent ${cls}`} />
            <p className="mt-1 font-mono text-xs" dir="ltr">{label} · {cls}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const meta = {
  title: 'Foundations/Tokens',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;

export const Tokens: StoryObj = {
  render: () => (
    <main className="space-y-10">
      <Swatches />
      <Pairs />
      <Type />
      <Radii />
    </main>
  ),
};
