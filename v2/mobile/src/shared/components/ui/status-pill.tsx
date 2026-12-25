import { Text, View } from 'react-native';

const TONES = {
  gray: {
    pill: 'bg-slate-100',
    dot: 'bg-slate-400',
    text: 'text-slate-600',
  },
  green: {
    pill: 'bg-emerald-50',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700',
  },
  orange: {
    pill: 'bg-amber-50',
    dot: 'bg-amber-500',
    text: 'text-amber-700',
  },
  red: { pill: 'bg-rose-50', dot: 'bg-rose-500', text: 'text-rose-700' },
  blue: {
    pill: 'bg-brand-100',
    dot: 'bg-brand-500',
    text: 'text-brand-700',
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
