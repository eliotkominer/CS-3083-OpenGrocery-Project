// Horizontal bar chart drawn with CSS. Each bar's value is also written out,
// so the chart reads the same without seeing the bars.
// rows: [{ label, value }]; unit: [singular, plural], e.g. ["store", "stores"]
export default function BarChart({ title, rows, unit: [singular, plural] }) {
  const max = Math.max(...rows.map((row) => row.value), 0);

  return (
    <figure className="bar-chart">
      <figcaption>{title}</figcaption>
      {rows.length === 0
        ? <p>No data for this range.</p>
        : (
          <ul>
            {rows.map((row) => (
              <li key={row.label}>
                <span className="bar-label">{row.label}</span>
                <span className="bar-track" aria-hidden="true">
                  <span
                    className="bar-fill"
                    style={{ inlineSize: max > 0 ? `${(row.value / max) * 100}%` : 0 }}
                  />
                </span>
                <span className="bar-value">
                  {row.value} {row.value === 1 ? singular : plural}
                </span>
              </li>
            ))}
          </ul>
        )}
    </figure>
  );
}
