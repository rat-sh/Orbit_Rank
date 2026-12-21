import { OrbitMark } from '@/shared/components/layouts/PortalShell';

type AuthCanvasProps = {
  title: React.ReactNode;
  body: string;
  children: React.ReactNode;
  variant?: 'form' | 'welcome';
  steps?: { title: string; body: string }[];
};

export function AuthCanvas({ title, body, children, variant = 'form', steps }: AuthCanvasProps) {
  if (variant === 'welcome') {
    return (
      <main className="authbox authbox--welcome">
        <section className="authL authL--welcome">
          <div>
            <OrbitMark className="text-orbit-ink" />
            <span className="mt-1 block pl-8 text-xs text-orbit-muted">OrbitRank</span>
          </div>
          <div>
            <h1 className="font-display text-[40px] font-semibold leading-[1.12] tracking-tight text-orbit-ink sm:text-[48px]">Run the test.<br />Keep the record.</h1>
            <p className="mt-3 max-w-sm text-[15px] text-orbit-muted">Choose your role to get a tailored experience.</p>
          </div>
          <div aria-label="Information" className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-orbit-muted">
            <span>About</span><span>Privacy</span><span>Terms</span><span>Help</span>
          </div>
        </section>
        <section className="authR authR--welcome" aria-label="Choose your role">{children}</section>
      </main>
    );
  }

  return (
    <main className="authbox">
      <section className="authL authL--form">
        <div className="auth-form-content">
          <OrbitMark className="mb-5" />
          {children}
        </div>
      </section>
      <section className="authR authR--message">
        <div className="relative z-10 max-w-[340px]">
          <OrbitMark className="mb-8 text-orbit-cream" />
          <h1 className="max-w-[280px] font-display text-4xl font-semibold leading-[1.1] text-orbit-cream">{title}</h1>
          <p className="mt-4 max-w-[340px] text-[15px] leading-relaxed text-[#C9D6CF]">{body}</p>
          {steps && steps.length > 0 && (
            <ol className="auth-steps">
              {steps.map((step, index) => (
                <li key={step.title} className="auth-steps__item">
                  <span className="auth-steps__number" aria-hidden="true">{index + 1}</span>
                  <span><strong>{step.title}</strong><small>{step.body}</small></span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </main>
  );
}
