import { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="border-b border-border bg-card px-6 lg:px-10 py-7 flex items-end justify-between gap-6">
      <div>
        {eyebrow ? (
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary mb-2">
            {eyebrow}
          </div>
        ) : null}
        <h1 className="font-display text-4xl lg:text-5xl text-foreground leading-[1.05] tracking-tight">
          {title}
        </h1>
        {subtitle ? (
          <p className="text-sm text-muted-foreground mt-2 max-w-xl">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
  );
}
