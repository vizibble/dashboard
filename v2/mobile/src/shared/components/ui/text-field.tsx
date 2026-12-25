import { Text, TextInput, View, type TextInputProps } from 'react-native';

type TextFieldProps = TextInputProps & {
  label: string;
  error?: string;
};

export function TextField({ label, error, className = '', ...props }: TextFieldProps) {
  return (
    <View className="gap-2">
      <Text className="text-sm font-semibold text-slate-700">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className={`min-h-[52px] rounded-2xl border bg-mist/60 px-4 text-base text-ink ${error ? 'border-rose-500' : 'border-line'} ${className}`}
        placeholderTextColor="#94a3b8"
        {...props}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" className="text-sm text-rose-700">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
