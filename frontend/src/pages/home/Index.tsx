import { Droplets, Gauge, Thermometer } from 'lucide-react';

import { Spinner } from '@/components/ui/spinner';
import { useSocket } from '@/hooks/useSocket';
import { Barometer } from '@/pages/home/components/barometer';
import { Chart } from '@/pages/home/components/chart';
import { DevicePicker } from '@/pages/home/components/device-picker';
import { HumidityWidget } from '@/pages/home/components/humidity';
import { MachineStatusChart } from '@/pages/home/components/machine-status-chart';
import { Temp } from '@/pages/home/components/temperature';
import { StatWidget } from '@/pages/home/components/widget';
import { useDeviceHistory } from '@/pages/home/hooks/fetch-device-history';
import { useSensorStore } from '@/pages/home/store/sensor-store';
import {
  DEFAULT_HUMIDITY_THRESHOLDS,
  DEFAULT_PRESSURE_THRESHOLDS,
  DEFAULT_TEMPERATURE_THRESHOLDS,
  getHumidityOptions,
  getPressureOptions,
  getTemperatureOptions,
  getRpmOptions,
} from '@/pages/home/utils/chart-options';


import { LoomCumulativeBarChart } from '@/pages/home/components/loom-cumulative-bar-chart';
import { LoomStats } from '@/pages/home/components/loom-stats';
import { NodeStats } from '@/pages/home/components/node-stats';
import { NodeStatusChart } from '@/pages/home/components/node-status-chart';
import { NodeCumulativeBarChart } from '@/pages/home/components/node-cumulative-bar-chart';
import { ThreadBreakChart } from '@/pages/home/components/thread-break-chart';
import { NodeAnalogCharts } from '@/pages/home/components/node-analog-charts';
import { useLoomTimeSeries } from '@/pages/home/hooks/use-loom-time-series';
import { useNodeTimeSeries } from '@/pages/home/hooks/use-node-time-series';

export const HomePage = () => {
  useSocket();
  const { isLoading: historyLoading } = useDeviceHistory();
  const selectedDeviceId = useSensorStore((s) => s.selectedDeviceId);
  const selectedDeviceType = useSensorStore((s) => s.selectedDeviceType);
  const history = useSensorStore((s) => s.history);

  const isTempHumidity = selectedDeviceType === 'temp_humidity';
  const isDiffPressure = selectedDeviceType === 'diff_pressure';
  const isLengthCount = selectedDeviceType === 'production_count';
  const isCount = selectedDeviceType === 'count';
  const isNode = selectedDeviceType?.toLowerCase() === 'node';

  const loomMetrics = useLoomTimeSeries(history, undefined, isCount);
  const nodeMetrics = useNodeTimeSeries(history, undefined);

  const temperatureOptions = getTemperatureOptions({
    times: history['temperature']?.times ?? [],
    temperatureData: (history['temperature']?.values as number[]) ?? [],
    thresholds: DEFAULT_TEMPERATURE_THRESHOLDS,
  });
  const humidityOptions = getHumidityOptions({
    times: history['humidity']?.times ?? [],
    humidityData: (history['humidity']?.values as number[]) ?? [],
    thresholds: DEFAULT_HUMIDITY_THRESHOLDS,
  });
  const pressureOptions = getPressureOptions({
    times: history['differential_pressure']?.times ?? [],
    differentialPressureData: (history['differential_pressure']?.values as number[]) ?? [],
    thresholds: DEFAULT_PRESSURE_THRESHOLDS,
  });
  const rpmOptions = getRpmOptions({
    times: loomMetrics.times.map(t => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })),
    rpmData: loomMetrics.rpmValues as number[],
  });

  return (
    <main className="flex flex-col w-full min-h-0">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-sm border-b px-4 sm:px-6 py-3">
        <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
          <DevicePicker />
        </div>
      </div>

      <div className="flex-1 p-3 sm:p-4 md:p-6 space-y-4 md:space-y-6">
        {!selectedDeviceId && (
          <div className="py-24 text-center text-muted-foreground">
            Please select a device to view its dashboard.
          </div>
        )}
        {/* Loading history */}
        {selectedDeviceId && historyLoading && (
          <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-muted-foreground py-16">
            <Spinner className="size-5 text-primary" />
            <span>Loading data...</span>
          </div>
        )}
        {/* Temp + Humidity */}
        {selectedDeviceId && !historyLoading && isTempHumidity && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-6">
              <StatWidget
                title="Humidity (Daily Avg)"
                icon={<Droplets className="text-blue-500" size={16} />}
              >
                <HumidityWidget />
              </StatWidget>
              <StatWidget
                title="Temperature (Daily Avg)"
                icon={<Thermometer className="text-orange-500" size={16} />}
              >
                <Temp />
              </StatWidget>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-6">
              <Chart title="Humidity" options={humidityOptions} />
              <Chart title="Temperature" options={temperatureOptions} />
            </div>
          </>
        )}
        {/* Differential Pressure */}
        {selectedDeviceId && !historyLoading && isDiffPressure && (
          <>
            <div className="w-full">
              <StatWidget
                title="Differential Pressure (Daily Avg)"
                icon={<Gauge className="text-green-500" size={16} />}
              >
                <Barometer />
              </StatWidget>
            </div>
            <div className="w-full">
              <Chart title="Differential Pressure" options={pressureOptions} />
            </div>
          </>
        )}
        {/* Fabric Production — Weaving Loom */}
        {selectedDeviceId && !historyLoading && (isLengthCount || isCount) && (
          <>
            {/* Stats */}
            <LoomStats summary={loomMetrics.summary} unit={isCount ? 'pcs' : 'kg'} />
            {/* Active / Idle / Offline timeline */}
            <MachineStatusChart
              statusData={loomMetrics.statusData}
              summary={loomMetrics.summary}
              isCount={isCount}
            />
            {/* Cumulative Chart */}
            <LoomCumulativeBarChart
              times={loomMetrics.times}
              values={loomMetrics.cumulativeValues}
              products={loomMetrics.products}
              isCount={isCount}
            />
            {/* RPM Line Chart */}
            {!isCount && <Chart title="RPM" options={rpmOptions} hideStats />}
          </>
        )}
        {/* Node Device  */}
        {selectedDeviceId && !historyLoading && isNode && (
          <div className="space-y-5 md:space-y-6">
            {/* Node Stats */}
            <NodeStats summary={nodeMetrics.summary} unit="kg" />
            {/* Active / Idle / Offline timeline */}
            <NodeStatusChart
              statusData={nodeMetrics.statusData}
              summary={nodeMetrics.summary}
            />
            {/* Correlated Production Pulses & Thread Break Downtime Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 mt-5">
              <NodeCumulativeBarChart
                times={nodeMetrics.times}
                values={nodeMetrics.cumulativeValues}
                unit="kg"
              />
              <ThreadBreakChart
                hourlyData={nodeMetrics.threadBreak.hourly}
                totalSeconds={nodeMetrics.threadBreak.totalSeconds}
                values={nodeMetrics.threadBreak.values}
              />
            </div>
            {/* Dynamic Analog Sensors */}
            <NodeAnalogCharts sensors={nodeMetrics.analogSensors} />
          </div>
        )}
      </div>
    </main>
  );
};
