import { View, type ViewProps } from 'react-native';

type CardProps = ViewProps & {
  className?: string;
};

/** Set the padding where it is used: a second `p-` class would not reliably win over a default. */
export function Card({ className = '', ...props }: CardProps) {
  return <View className={`rounded-2xl bg-white ${className}`} {...props} />;
}
