import { View, type ViewProps } from 'react-native';

type CardProps = ViewProps & {
  className?: string;
};

export function Card({ className = '', ...props }: CardProps) {
  return <View className={`rounded-3xl bg-white p-4 dark:bg-slate-900 ${className}`} {...props} />;
}
