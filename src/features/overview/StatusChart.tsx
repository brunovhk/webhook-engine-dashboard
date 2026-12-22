import {
  Bar,
  BarChart,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { components } from '../../core/api/schema.gen';
import { EmptyState } from '../../shared/ui/feedback';
import { formatCount } from './format';
import { toStatusSeries } from './status-series';

type Counts = components['schemas']['DeliveryCountsDto'];

export function StatusChart({ counts }: { counts: Counts }) {
  if (counts.total === 0) {
    return <EmptyState message="No deliveries in this window." />;
  }
  const series = toStatusSeries(counts);

  return (
    <>
      <div aria-hidden="true" className="h-56">
        <ResponsiveContainer>
          <BarChart
            data={series}
            layout="vertical"
            margin={{ right: 40 }}
            accessibilityLayer={false}
          >
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="label"
              width={104}
              tickLine={false}
              tick={{ fill: '#475569', fontSize: 13 }}
            />
            <Tooltip cursor={{ fill: '#f1f5f9' }} />
            <Bar
              dataKey="count"
              name="Deliveries"
              barSize={20}
              // A zero would otherwise have no bar, and so no label.
              minPointSize={1}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="count"
                position="right"
                fill="#0f172a"
                fontSize={13}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Deliveries by status</caption>
        <thead>
          <tr>
            <th scope="col">Status</th>
            <th scope="col">Deliveries</th>
          </tr>
        </thead>
        <tbody>
          {series.map(({ label, count }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{formatCount(count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
