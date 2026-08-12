import React, { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'amber' | 'emerald';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  children,
  className = '',
  disabled,
  ...props
}) => {
  let variantClasses = 'bg-amber-500 text-slate-950 hover:bg-amber-400 font-bold shadow-xs focus:ring-2 focus:ring-amber-500/50';
  
  if (variant === 'secondary') {
    variantClasses = 'bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white border border-slate-700/70 font-semibold';
  } else if (variant === 'danger') {
    variantClasses = 'bg-rose-600 text-white hover:bg-rose-500 font-semibold shadow-xs focus:ring-2 focus:ring-rose-500/50';
  } else if (variant === 'outline') {
    variantClasses = 'bg-slate-900/80 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/80 font-medium';
  } else if (variant === 'amber') {
    variantClasses = 'bg-amber-500 text-slate-950 hover:bg-amber-400 font-bold shadow-xs focus:ring-2 focus:ring-amber-500/50';
  } else if (variant === 'emerald') {
    variantClasses = 'bg-emerald-600 text-white hover:bg-emerald-500 font-semibold shadow-xs focus:ring-2 focus:ring-emerald-500/50';
  }

  let sizeClasses = 'px-4 py-2 text-xs md:text-sm';
  if (size === 'sm') sizeClasses = 'px-2.5 py-1.5 text-xs';
  if (size === 'lg') sizeClasses = 'px-5 py-2.5 text-sm md:text-base';

  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center rounded-lg transition-all duration-150 cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${variantClasses} ${sizeClasses} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
