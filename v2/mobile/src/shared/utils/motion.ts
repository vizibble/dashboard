import { FadeInDown, FadeOutUp, ReduceMotion } from 'react-native-reanimated';

export const motion = {
  toastIn: FadeInDown.duration(220).reduceMotion(ReduceMotion.System),
  toastOut: FadeOutUp.duration(160).reduceMotion(ReduceMotion.System),
  modalIn: FadeInDown.duration(220).springify().damping(24).reduceMotion(ReduceMotion.System),
};
