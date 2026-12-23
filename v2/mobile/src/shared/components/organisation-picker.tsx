import { Pressable, Text, View } from 'react-native';

import { useOrganisation } from '@/shared/context/organisation-context';
import { colors } from '@/shared/utils/theme';
import { AppModal } from './ui/app-modal';
import { Icon } from './ui/icon';

export function OrganisationPicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { organisations, organisation, selectOrganisation } = useOrganisation();

  return (
    <AppModal onClose={onClose} title="Choose organisation" visible={open}>
      <View className="gap-2">
        {organisations.map((item) => {
          const active = item.id === organisation?.id;

          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              className={`min-h-[52px] flex-row items-center gap-3 rounded-2xl px-4 ${
                active ? 'bg-brand-100 dark:bg-slate-800' : 'bg-mist/60 active:bg-mist dark:bg-slate-950'
              }`}
              onPress={() => {
                selectOrganisation(item.id);
                onClose();
              }}
            >
              <Icon color={active ? colors.brandDark : colors.muted} name="building" size={18} />
              <Text
                className={`flex-1 text-base font-semibold ${
                  active ? 'text-brand-700 dark:text-brand-200' : 'text-ink dark:text-slate-100'
                }`}
                numberOfLines={1}
              >
                {item.name}
              </Text>
              {active ? <Icon color={colors.brandDark} name="check" size={16} /> : null}
            </Pressable>
          );
        })}
      </View>
    </AppModal>
  );
}
