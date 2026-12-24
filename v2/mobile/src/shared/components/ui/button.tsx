import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';

type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'ghost';

type ButtonProps = Omit<PressableProps, 'children'> & {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  className?: string;
};

const buttonStyles: Record<ButtonVariant, string> = {
  primary: 'bg-brand-500 active:bg-brand-600',
  secondary: 'border border-line bg-white active:bg-slate-50 dark:border-slate-700 dark:bg-slate-900',
  destructive: 'bg-rose-600 active:bg-rose-700',
  ghost: 'bg-transparent active:bg-slate-100 dark:active:bg-slate-800',
};

const labelStyles: Record<ButtonVariant, string> = {
  primary: 'text-white',
  secondary: 'text-slate-800 dark:text-slate-100',
  destructive: 'text-white',
  ghost: 'text-slate-700 dark:text-slate-200',
};

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  className = '',
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      className={`min-h-[50px] flex-row items-center justify-center rounded-full px-5 ${buttonStyles[variant]} ${isDisabled ? 'opacity-55' : ''} ${className}`}
      disabled={isDisabled}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'secondary' || variant === 'ghost' ? '#334155' : '#ffffff'} />
      ) : (
        <Text className={`text-base font-semibold ${labelStyles[variant]}`}>{label}</Text>
      )}
    </Pressable>
  );
}
