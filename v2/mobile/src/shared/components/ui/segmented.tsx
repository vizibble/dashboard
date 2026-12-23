import { Pressable, Text, View } from 'react-native';

type Option<T extends string> = { value: T; label: string; count?: number };

type SegmentedProps<T extends string> = {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
};

/** Pill tabs used to filter a list. */
export function Segmented<T extends string>({ value, options, onChange }: SegmentedProps<T>) {
  return (
    <View accessibilityRole="tablist" className="flex-row gap-2">
      {options.map((option) => {
        const active = option.value === value;

        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            className={`flex-row items-center gap-1.5 rounded-full px-4 py-2 ${
              active ? 'bg-ink dark:bg-brand-500' : 'bg-white dark:bg-slate-900'
            }`}
            onPress={() => onChange(option.value)}
          >
            <Text
              className={`text-sm font-semibold ${active ? 'text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              {option.label}
            </Text>
            {option.count !== undefined ? (
              <Text className={`text-xs font-semibold ${active ? 'text-white/70' : 'text-slate-400'}`}>
                {option.count}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
