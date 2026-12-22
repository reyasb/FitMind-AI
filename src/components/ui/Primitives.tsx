import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Dumbbell,
  Info,
  X,
} from 'lucide-react';
import { ToastMessage } from '../../types/fitness';

interface SurfaceCardProps {
  children: React.ReactNode;
  className?: string;
  accent?: boolean;
  elevated?: boolean;
  onClick?: () => void;
}

export const SurfaceCard: React.FC<SurfaceCardProps> = ({
  children,
  className = '',
  accent = false,
  elevated = false,
  onClick,
}) => {
  const bg = elevated ? 'bg-[#171E18]' : 'bg-[#121713]';
  const border = accent
    ? 'border-[#B6F23A]/28 lime-glow-surface'
    : 'border-[rgba(182,242,58,0.12)] hover:border-[rgba(182,242,58,0.22)]';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full text-left rounded-2xl ${bg} border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B6F23A] ${border} ${className}`}
      >
        {children}
      </button>
    );
  }

  return (
    <div
      className={`rounded-2xl ${bg} border transition-colors duration-200 ${border} ${className}`}
    >
      {children}
    </div>
  );
};

interface MetricCardProps {
  label: string;
  value: string;
  unit?: string;
  sublabel: string;
  delta?: string;
  deltaTone?: 'positive' | 'neutral' | 'caution';
  progressPct?: number;
  icon?: React.ReactNode;
  onClick?: () => void;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  unit,
  sublabel,
  delta,
  deltaTone = 'positive',
  progressPct,
  icon,
  onClick,
}) => {
  const deltaColor =
    deltaTone === 'positive'
      ? 'text-[#B6F23A]'
      : deltaTone === 'caution'
      ? 'text-amber-400'
      : 'text-[#A0A89D]';

  return (
    <SurfaceCard
      onClick={onClick}
      className={`p-5 flex flex-col justify-between gap-3.5 ${
        onClick ? 'group hover:bg-[#171E18]' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-[#A0A89D]">{label}</span>
        <div className="flex items-center gap-1.5">
          {icon && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#171E18] border border-[rgba(182,242,58,0.12)] text-[#B6F23A]">
              {icon}
            </span>
          )}
          {onClick && (
            <ArrowUpRight className="h-3.5 w-3.5 text-[#6F796F] group-hover:text-[#B6F23A] transition-colors" />
          )}
        </div>
      </div>

      <div>
        <div className="flex items-baseline gap-1.5">
          <span
            className="text-2xl font-bold tracking-tight text-[#F5F7F2] tabular-nums"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {value}
          </span>
          {unit && (
            <span className="text-xs font-medium text-[#A0A89D] tabular-nums">{unit}</span>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-[#A0A89D] truncate">{sublabel}</span>
          {delta && (
            <span className={`font-mono font-medium tabular-nums shrink-0 ${deltaColor}`}>
              {delta}
            </span>
          )}
        </div>
      </div>

      {typeof progressPct === 'number' && <ProgressBar value={progressPct} label={label} />}
    </SurfaceCard>
  );
};

interface ProgressBarProps {
  value: number;
  label?: string;
  tone?: 'lime' | 'secondary' | 'amber';
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  label,
  tone = 'lime',
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  const barColor =
    tone === 'lime'
      ? 'bg-[#B6F23A]'
      : tone === 'amber'
      ? 'bg-amber-400'
      : 'bg-[#8FBF31]';

  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-[#1B231D]"
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || 'Progress'}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};

interface RadialRingProps {
  valuePct: number;
  size?: number;
  strokeWidth?: number;
  centerLabel: string;
  centerSublabel?: string;
}

export const RadialRing: React.FC<RadialRingProps> = ({
  valuePct,
  size = 92,
  strokeWidth = 7,
  centerLabel,
  centerSublabel,
}) => {
  const clamped = Math.max(0, Math.min(100, valuePct));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#1B231D"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#B6F23A"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-sm font-bold font-mono text-[#F5F7F2] tabular-nums leading-none">
          {centerLabel}
        </span>
        {centerSublabel && (
          <span className="mt-0.5 text-[10px] text-[#6F796F]">{centerSublabel}</span>
        )}
      </div>
    </div>
  );
};

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#0C100D] p-1 border border-[rgba(182,242,58,0.12)]"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B6F23A] ${
              active
                ? 'bg-[#B6F23A] text-[#080A08]'
                : 'text-[#A0A89D] hover:text-[#F5F7F2]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface ModuleHeaderProps {
  title: string;
  subtitle: string;
  meta?: string;
  action?: React.ReactNode;
}

export const ModuleHeader: React.FC<ModuleHeaderProps> = ({
  title,
  subtitle,
  meta,
  action,
}) => {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between pb-5 border-b border-[rgba(182,242,58,0.12)]">
      <div className="space-y-1">
        {meta && <p className="text-xs font-medium text-[#B6F23A]">{meta}</p>}
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#F5F7F2]">
          {title}
        </h1>
        <p className="text-sm text-[#A0A89D] max-w-2xl leading-relaxed">{subtitle}</p>
      </div>
      {action && <div className="shrink-0 flex flex-wrap items-center gap-2.5">{action}</div>}
    </div>
  );
};

export const DemoNotice: React.FC<{ text: string }> = ({ text }) => (
  <div className="flex items-start gap-3 rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.12)] px-4 py-3 text-xs text-[#A0A89D]">
    <Info className="h-4 w-4 shrink-0 text-[#8FBF31] mt-0.5" aria-hidden="true" />
    <p className="leading-relaxed">{text}</p>
  </div>
);

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => (
  <div className="rounded-2xl border border-dashed border-[rgba(182,242,58,0.18)] bg-[#0C100D]/70 px-6 py-10 text-center flex flex-col items-center justify-center gap-3">
    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#171E18] text-[#B6F23A]">
      {icon}
    </span>
    <div className="space-y-1 max-w-md">
      <p className="text-sm font-semibold text-[#F5F7F2]">{title}</p>
      <p className="text-xs text-[#A0A89D] leading-relaxed">{description}</p>
    </div>
    {action && <div className="pt-1">{action}</div>}
  </div>
);

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = 'h-16 w-full' }) => (
  <div className={`animate-pulse rounded-xl bg-[#171E18] ${className}`} aria-hidden="true" />
);

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-lg',
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative z-10 w-full ${maxWidthClass} rounded-2xl bg-[#121713] border border-[rgba(182,242,58,0.2)] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[rgba(182,242,58,0.12)]">
          <div>
            <h2 className="text-base font-bold text-[#F5F7F2]">{title}</h2>
            {subtitle && <p className="text-xs text-[#A0A89D] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#A0A89D] hover:text-[#F5F7F2] hover:bg-[#171E18]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}) => (
  <Modal open={open} onClose={onCancel} title={title} maxWidthClass="max-w-md">
    <div className="space-y-5">
      <div className="flex items-start gap-3 text-sm text-[#A0A89D]">
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
        <p className="leading-relaxed">{description}</p>
      </div>
      <div className="flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-[rgba(182,242,58,0.15)] bg-[#171E18] px-4 py-2 text-xs font-semibold text-[#F5F7F2] hover:bg-[#1E2720]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a]"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </Modal>
);

export const ToastViewport: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)]">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl bg-[#171E18] border border-[#B6F23A]/30 px-4 py-3 shadow-2xl text-xs text-[#F5F7F2]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${
                toast.tone === 'error'
                  ? 'text-red-400'
                  : toast.tone === 'info'
                  ? 'text-[#A0A89D]'
                  : 'text-[#B6F23A]'
              }`}
            />
            <span className="leading-snug">{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className="text-[#6F796F] hover:text-[#F5F7F2] shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#121713] via-[#0C100D] to-[#080A08] text-[#A0A89D] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Dumbbell className="h-6 w-6 text-[#B6F23A]/70" aria-hidden="true" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-[#A0A89D]">{fallbackTitle}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
