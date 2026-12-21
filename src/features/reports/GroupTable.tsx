import type { GroupRow } from '../../domain/reports';
import { InfoTip } from '../../ui/InfoTip';
import { formatSigned } from '../../lib/format';
import { Card } from '../../ui/Card';

export function GroupTable({
  title,
  rows,
  empty = 'No trades in this view.',
  help,
}: {
  title: string;
  /** What the card groups by, shown in an info tip beside the title. */
  help?: string;
  rows: GroupRow[];
  empty?: string;
}) {
  const maxAbs = Math.max(0.01, ...rows.map((r) => Math.abs(r.totalR)));

  return (
    <Card flush className="mb-4 flex break-inside-avoid flex-col">
      <h3 className="flex items-center gap-1.5 px-4 pt-4 pb-2 font-semibold sm:px-5">
        {title}
        {help && <InfoTip label={title} text={help} />}
      </h3>
      {rows.length === 0 ? (
        <p className="px-4 pb-4 text-muted sm:px-5">{empty}</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-xs whitespace-nowrap text-muted">
            <tr>
              <th className="px-4 py-2 text-left font-medium sm:px-5">Group</th>
              <th className="px-2 py-2 text-right font-medium">Trades</th>
              <th className="px-2 py-2 text-right font-medium">Win %</th>
              <th className="px-4 py-2 text-left font-medium sm:px-5">Total R</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => {
              const pct = (Math.abs(r.totalR) / maxAbs) * 50;
              return (
                <tr key={r.key}>
                  <td className="max-w-40 truncate px-4 py-2 sm:max-w-56 sm:px-5" title={r.label}>
                    {r.label}
                  </td>
                  <td className="px-2 py-2 text-right text-muted num">{r.trades}</td>
                  <td className="px-2 py-2 text-right num">
                    {r.winRate != null ? `${r.winRate}%` : '-'}
                  </td>
                  <td className="px-4 py-2 sm:px-5">
                    <div className="flex items-center gap-2">
                      <div className="relative hidden h-2.5 w-32 shrink-0 sm:block" aria-hidden>
                        <div className="absolute inset-y-0 left-1/2 w-px bg-border" />
                        {r.totalR !== 0 && (
                          <div
                            className={`absolute inset-y-0 ${r.totalR > 0 ? 'left-1/2 rounded-r-sm bg-profit' : 'right-1/2 rounded-l-sm bg-loss'}`}
                            style={{ width: `${pct}%` }}
                          />
                        )}
                      </div>
                      <span className="w-14 text-right text-xs whitespace-nowrap num">
                        {formatSigned(r.totalR, 2, 'R')}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}
