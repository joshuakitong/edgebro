import { Card } from '../../ui/Card';
import { PageHeader } from '../../ui/states';

export function JournalPage() {
  return (
    <>
      <PageHeader title="Journal" />
      <Card>
        <h2 className="text-base font-semibold">Nothing journaled yet</h2>
        <p className="mt-1 text-muted">Trading days and trades arrive in the next features.</p>
      </Card>
    </>
  );
}
