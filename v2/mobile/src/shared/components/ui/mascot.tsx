import { Image, View } from 'react-native';
import Animated, { useReducedMotion, type CSSAnimationProperties } from 'react-native-reanimated';

import body from '../../../../assets/images/mascot-body.png';
import eyes from '../../../../assets/images/mascot-eyes.png';

/** Width over height of the mascot images. */
const RATIO = 349 / 454;

const breathe: CSSAnimationProperties = {
  animationName: {
    '0%': { transform: [{ rotate: '-2deg' }, { scaleX: 1 }, { scaleY: 1 }] },
    '25%': { transform: [{ rotate: '0deg' }, { scaleX: 0.985 }, { scaleY: 1.03 }] },
    '50%': { transform: [{ rotate: '2deg' }, { scaleX: 1 }, { scaleY: 1 }] },
    '75%': { transform: [{ rotate: '0deg' }, { scaleX: 0.985 }, { scaleY: 1.03 }] },
    '100%': { transform: [{ rotate: '-2deg' }, { scaleX: 1 }, { scaleY: 1 }] },
  },
  animationDuration: '4s',
  animationIterationCount: 'infinite',
  animationTimingFunction: 'ease-in-out',
};

const blink: CSSAnimationProperties = {
  animationName: {
    '0%': { transform: [{ scaleY: 1 }] },
    '90%': { transform: [{ scaleY: 1 }] },
    '95%': { transform: [{ scaleY: 0.1 }] },
    '100%': { transform: [{ scaleY: 1 }] },
  },
  animationDuration: '3.2s',
  animationIterationCount: 'infinite',
};

/** The Vizibble mascot, breathing and blinking. Decorative, so screen readers skip it. */
export function Mascot({ size }: { size: number }) {
  const reducedMotion = useReducedMotion();

  const image = { width: size * RATIO, height: size };

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ transformOrigin: 'bottom' }, reducedMotion ? undefined : breathe]}>
        <Image source={body} style={image} />
        {/* The eyes sit 37% down the image, so they close towards their own middle. */}
        <Animated.View
          style={[
            { position: 'absolute', transformOrigin: ['50%', '37%', 0] },
            reducedMotion ? undefined : blink,
          ]}
        >
          <Image source={eyes} style={image} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}
