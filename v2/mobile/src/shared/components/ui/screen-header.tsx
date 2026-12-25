import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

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
          <Text className="text-3xl font-bold tracking-tight text-ink" numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? <Text className="text-sm leading-5 text-slate-500">{subtitle}</Text> : null}
        </View>
        {right}
      </View>
    </View>
  );
}

export function BackButton() {
  return (
    <Pressable
      accessibilityLabel="Go back"
      accessibilityRole="button"
      className="size-11 items-center justify-center rounded-full bg-white active:opacity-70"
      hitSlop={8}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
    >
      <Icon color={colors.ink} name="back" size={18} />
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
      className="flex-row items-center gap-1.5 self-start rounded-full bg-white px-3 py-1.5 active:opacity-70"
      disabled={!onPress}
      onPress={onPress}
    >
      <Icon color={colors.brand} name="building" size={13} />
      <Text className="max-w-[220px] text-xs font-semibold text-slate-700" numberOfLines={1}>
        {name}
      </Text>
      {onPress ? <Icon color={colors.muted} name="chevronDown" size={11} /> : null}
    </Pressable>
  );
}
