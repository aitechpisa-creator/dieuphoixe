import { cn } from '@/lib/utils';

type Variant = 'teacher' | 'coordinator' | 'admin';

const variantStyles: Record<Variant, string> = {
  teacher: 'border-orange-200/80 bg-white/60 text-slate-600',
  coordinator: 'border-orange-200/80 bg-white/60 text-slate-600',
  admin: 'border-violet-200/80 bg-white/60 text-slate-600',
};

/**
 * Dòng credit PISA — mặc định cuối trang; `placement="top"` để đặt sát mép trên (dưới thanh hệ thống).
 */
export function PisaProductCredit({
  variant,
  className,
  placement = 'bottom',
}: {
  variant: Variant;
  className?: string;
  placement?: 'top' | 'bottom';
}) {
  const isTop = placement === 'top';
  const shell = cn(
    'px-4 text-center text-[11px] sm:text-xs leading-snug tracking-wide',
    isTop ? 'shrink-0 border-b py-2.5' : 'mt-auto border-t py-3',
    variantStyles[variant],
    className,
  );

  const inner = (
    <p className="text-muted-foreground">
      <span className="font-medium text-slate-700">Một sản phẩm của Tổ AI & Tech</span>
      <span className="mx-1.5 text-slate-400" aria-hidden>
        —
      </span>
      <span className="font-semibold text-slate-800 tabular-nums">PISA</span>
    </p>
  );

  if (isTop) {
    return (
      <div className={shell} role="note" aria-label="Thông tin sản phẩm">
        {inner}
      </div>
    );
  }

  return (
    <footer className={shell} role="contentinfo">
      {inner}
    </footer>
  );
}
