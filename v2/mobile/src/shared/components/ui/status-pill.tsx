import { Text, View } from 'react-native';

const TONES = {
  gray: {
    pill: 'bg-slate-100 dark:bg-slate-800',
    dot: 'bg-slate-400',
    text: 'text-slate-600 dark:text-slate-300',
  },
  green: {
    pill: 'bg-emerald-50 dark:bg-emerald-950',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-400',
  },
  orange: {
    pill: 'bg-amber-50 dark:bg-amber-950',
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
  },
  red: { pill: 'bg-rose-50 dark:bg-rose-950', dot: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-400' },
  blue: {
    pill: 'bg-brand-100 dark:bg-slate-800',
    dot: 'bg-brand-500',
    text: 'text-brand-700 dark:text-brand-200',
  },
} as const;

export type StatusTone = keyof typeof TONES;

/** Coloured dot + label, same as the web Indicator. */
export function StatusPill({ tone = 'gray', label }: { tone?: StatusTone; label: string }) {
  const style = TONES[tone];

  return (
    <View className={`flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1 ${style.pill}`}>
      <View className={`size-1.5 rounded-full ${style.dot}`} />
      <Text className={`text-xs font-semibold ${style.text}`}>{label}</Text>
    </View>
  );
}

/** Small round status dot. */
export function StatusDot({ tone = 'gray' }: { tone?: StatusTone }) {
  return <View className={`size-2.5 rounded-full ${TONES[tone].dot}`} />;
}
