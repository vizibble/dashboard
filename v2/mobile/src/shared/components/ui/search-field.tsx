import { Pressable, TextInput, View } from 'react-native';

import { colors } from '@/shared/utils/theme';
import { Icon } from './icon';

type SearchFieldProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
};

export function SearchField({ value, onChangeText, placeholder }: SearchFieldProps) {
  return (
    <View className="min-h-[50px] flex-row items-center gap-2 rounded-full bg-white px-4 dark:bg-slate-900">
      <Icon color={colors.placeholder} name="search" size={17} />
      <TextInput
        accessibilityLabel={placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        className="flex-1 py-3 text-base text-ink dark:text-slate-100"
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        returnKeyType="search"
        value={value}
      />
      {value ? (
        <Pressable accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChangeText('')}>
          <Icon color={colors.placeholder} name="close" size={17} />
        </Pressable>
      ) : null}
    </View>
  );
}
