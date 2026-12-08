import { money } from "@cashflow/shared";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";

export function BalanceChart({
  rows,
  currency,
}: {
  rows: { name: string; amount: bigint }[];
  currency: string;
}) {
  const data = rows.map((row) => ({
    name: row.name,
    value: money.toNumber(row.amount, currency),
  }));
  return (
    <div className="w-full" style={{ height: data.length * 36 + 16 }} aria-hidden>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 8 }}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="name"
            width={72}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
          />
          <ReferenceLine x={0} stroke="var(--color-border)" />
          <Bar dataKey="value" radius={4} isAnimationActive={false}>
            {data.map((d) => (
              <Cell
                key={d.name}
                fill={d.value >= 0 ? "var(--color-inflow)" : "var(--color-outflow)"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
