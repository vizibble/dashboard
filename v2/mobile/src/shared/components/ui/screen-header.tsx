import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, useColorScheme, View } from 'react-native';

import { colors } from '@/shared/utils/theme';
import { Icon } from './icon';

type ScreenHeaderProps = {
  title: string;
  /** Small line above the title, e.g. the organisation. */
  eyebrow?: ReactNode;
  subtitle?: string;
  right?: ReactNode;
  back?: boolean;
};

export function ScreenHeader({ title, eyebrow, subtitle, right, back }: ScreenHeaderProps) {
  return (
    <View className="mb-5 gap-3">
      {back ? <BackButton /> : null}
      <View className="flex-row items-end justify-between gap-3">
        <View className="flex-1 gap-1">
          {eyebrow}
          <Text className="text-3xl font-bold tracking-tight text-ink dark:text-slate-100" numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text className="text-sm leading-5 text-slate-500 dark:text-slate-400">{subtitle}</Text>
          ) : null}
        </View>
        {right}
      </View>
    </View>
  );
}

export function BackButton() {
  const scheme = useColorScheme();

  return (
    <Pressable
      accessibilityLabel="Go back"
      accessibilityRole="button"
      className="size-11 items-center justify-center rounded-full bg-white active:opacity-70 dark:bg-slate-900"
      hitSlop={8}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
    >
      <Icon color={scheme === 'dark' ? '#e2e8f0' : colors.ink} name="back" size={18} />
    </Pressable>
  );
}

/** Pressable pill showing the current organisation. */
export function OrganisationPill({ name, onPress }: { name: string; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityHint="Change organisation"
      accessibilityLabel={`Organisation: ${name}`}
      accessibilityRole="button"
      className="flex-row items-center gap-1.5 self-start rounded-full bg-white px-3 py-1.5 active:opacity-70 dark:bg-slate-900"
      disabled={!onPress}
      onPress={onPress}
    >
      <Icon color={colors.brand} name="building" size={13} />
      <Text
        className="max-w-[220px] text-xs font-semibold text-slate-700 dark:text-slate-200"
        numberOfLines={1}
      >
        {name}
      </Text>
      {onPress ? <Icon color={colors.muted} name="chevronDown" size={11} /> : null}
    </Pressable>
  );
}
