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
  secondary: 'border border-line bg-white active:bg-slate-50',
  destructive: 'bg-rose-600 active:bg-rose-700',
  ghost: 'bg-transparent active:bg-slate-100',
};

const labelStyles: Record<ButtonVariant, string> = {
  primary: 'text-brand-900',
  secondary: 'text-slate-800',
  destructive: 'text-white',
  ghost: 'text-slate-700',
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
        <ActivityIndicator color={variant === 'destructive' ? '#ffffff' : '#334155'} />
      ) : (
        <Text className={`text-base font-semibold ${labelStyles[variant]}`}>{label}</Text>
      )}
    </Pressable>
  );
}
