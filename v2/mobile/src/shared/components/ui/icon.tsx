import { SymbolView } from 'expo-symbols';

/** SF Symbols on iOS, Material Symbols on Android and web. */
const ICONS = {
  home: { ios: 'square.grid.2x2.fill', android: 'space_dashboard' },
  dashboard: { ios: 'chart.bar.fill', android: 'dashboard' },
  devices: { ios: 'sensor.fill', android: 'sensors' },
  alerts: { ios: 'bell.fill', android: 'notifications' },
  more: { ios: 'person.crop.circle', android: 'account_circle' },
  back: { ios: 'chevron.left', android: 'arrow_back' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more' },
  search: { ios: 'magnifyingglass', android: 'search' },
  close: { ios: 'xmark.circle.fill', android: 'cancel' },
  building: { ios: 'building.2.fill', android: 'apartment' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout' },
  clock: { ios: 'clock', android: 'schedule' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  bolt: { ios: 'bolt.fill', android: 'bolt' },
  check: { ios: 'checkmark', android: 'check' },
  wifi: { ios: 'wifi', android: 'wifi' },
  wifiOff: { ios: 'wifi.slash', android: 'wifi_off' },
  location: { ios: 'mappin.and.ellipse', android: 'location_on' },
  template: { ios: 'square.stack.3d.up.fill', android: 'layers' },
  bellBadge: { ios: 'bell.badge.fill', android: 'notifications_active' },
  document: { ios: 'doc.text.fill', android: 'description' },
  privacy: { ios: 'lock.fill', android: 'lock' },
  trash: { ios: 'trash.fill', android: 'delete' },
  star: { ios: 'star.fill', android: 'star' },
} as const;

export type IconName = keyof typeof ICONS;

type IconProps = {
  name: IconName;
  size?: number;
  color: string;
};

export function Icon({ name, size = 20, color }: IconProps) {
  const icon = ICONS[name];

  return (
    <SymbolView
      name={{ ios: icon.ios, android: icon.android, web: icon.android }}
      size={size}
      tintColor={color}
    />
  );
}
