import { Button } from '@astryxdesign/core/Button';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { useEffect, useState } from 'react';
import { go } from '../App';
import { get, type Account, type Job } from '../api';
import { kindName, Page, Stat, Status, useNotify, when } from '../ui';
import type { Intent } from './Playground';

type Row = Job & Record<string, unknown>;

export function Overview({ onOpen }: { onOpen: (i: Intent) => void }) {
  const [account, setAccount] = useState<Account>();
  const [jobs, setJobs] = useState<Row[]>([]);
  const notify = useNotify();
  useEffect(() => {
    Promise.all([get<Account>('/api/v1/account'), get<{ requests: Row[] }>('/api/v1/requests')])
      .then(([a, r]) => { setAccount(a); setJobs(r.requests); })
      .catch(notify.fail);
  }, []);

  const used = account?.account.pages_this_month ?? 0;
  const limit = account?.account.monthly_page_limit ?? 0;
  const finished = jobs.filter((j) => j.status === 'complete' || j.status === 'failed');
  const ok = finished.filter((j) => j.status === 'complete').length;

  return (
    <Page title="Usage" subtitle="Pages processed on this account.">
      <Grid columns={{ minWidth: 200, max: 4 }} gap={3}>
        <Stat label="Pages this month" value={used} hint={limit ? `${Math.max(0, limit - used)} left of ${limit}` : 'No monthly limit'} />
        <Stat label="Recent requests" value={jobs.length} hint="Last 100 at most" />
        <Stat label="Success rate" value={finished.length ? `${Math.round((ok / finished.length) * 100)}%` : '—'} hint={`${finished.length - ok} failed`} />
        <Stat label="Results kept for" value={account ? `${account.limits.result_ttl_hours} h` : '—'} hint="Then deleted automatically" />
      </Grid>
      {limit > 0 && <ProgressBar label="Monthly quota" value={Math.min(used, limit)} max={limit} hasValueLabel variant={used >= limit * 0.9 ? 'warning' : 'accent'} />}
      <Divider />
      <VStack gap={2}>
        <HStack hAlign="between" vAlign="center">
          <Heading level={3}>Latest requests</Heading>
          <Button label="View all" variant="ghost" size="sm" onClick={() => go('documents')} />
        </HStack>
        <Table<Row> data={jobs.slice(0, 5)} idKey="request_id" hasHover
          emptyState={<EmptyState title="Nothing processed yet" description="Run your first document in the playground." isCompact
            actions={<Button label="Open playground" onClick={() => go('playground')} />} />}
          columns={[
            { key: 'filename', header: 'File' },
            { key: 'status', header: 'Status', renderCell: (r) => <Status value={r.status} /> },
            { key: 'page_count', header: 'Pages' },
            { key: 'created_at', header: 'Created', renderCell: (r) => when(r.created_at) },
            { key: 'open', header: '', renderCell: (r) => <Button label="Open" size="sm" onClick={() => (r.kind === 'statement' ? go(`statements/${r.request_id}`) : r.kind === 'record' ? go(`doc/_/${r.request_id}`) : onOpen({ type: 'request', id: r.request_id, kind: r.kind }))} /> },
          ]} />
      </VStack>
      {(account?.usage.length ?? 0) > 0 && (
        <VStack gap={2}>
          <Heading level={3}>Usage, last 30 days</Heading>
          <Table data={account!.usage.map((u) => ({ ...u, id: u.day + u.kind }))} idKey="id" density="compact" columns={[
            { key: 'day', header: 'Day' }, { key: 'kind', header: 'Task', renderCell: (u) => kindName[u.kind] ?? u.kind },
            { key: 'requests', header: 'Requests' }, { key: 'pages', header: 'Pages' },
          ]} />
        </VStack>
      )}
    </Page>
  );
}
