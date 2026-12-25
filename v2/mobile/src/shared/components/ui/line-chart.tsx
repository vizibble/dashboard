import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const HEIGHT = 96;

type Point = { t: Date; value: number };

/** A trend line with its highest and lowest value and the period it covers. */
export function LineChart({
  points,
  color,
  format,
}: {
  points: Point[];
  color: string;
  format: (value: number) => string;
}) {
  const [width, setWidth] = useState(0);

  const values = points.map((point) => point.value);

  const min = Math.min(...values);

  const max = Math.max(...values);

  const start = points[0].t.getTime();

  const duration = points.at(-1)!.t.getTime() - start || 1;

  const line = points
    .map((point, index) => {
      const x = ((point.t.getTime() - start) / duration) * width;

      const y = 2 + (1 - (point.value - min) / (max - min || 1)) * (HEIGHT - 4);

      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const when = (date: Date) =>
    date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  return (
    <View
      accessibilityLabel={`Trend from ${format(min)} to ${format(max)}`}
      accessible
      className="mt-2 gap-1"
    >
      <Text className="text-xs text-slate-500">High {format(max)}</Text>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
        {width > 0 ? (
          <Svg height={HEIGHT} width={width}>
            <Path d={`${line} L${width} ${HEIGHT} L0 ${HEIGHT} Z`} fill={color} fillOpacity={0.12} />
            <Path d={line} fill="none" stroke={color} strokeLinejoin="round" strokeWidth={2} />
          </Svg>
        ) : null}
      </View>
      <Text className="text-xs text-slate-500">Low {format(min)}</Text>
      <View className="flex-row justify-between">
        <Text className="text-xs text-slate-400">{when(points[0].t)}</Text>
        <Text className="text-xs text-slate-400">{when(points.at(-1)!.t)}</Text>
      </View>
    </View>
  );
}
