import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { HStack } from '@astryxdesign/core/Stack';
import { Table } from '@astryxdesign/core/Table';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { go } from '../App';
import { del, get, type Job } from '../api';
import { kindName, Page, Status, useNotify, when } from '../ui';
import type { Intent } from './Playground';

type Row = Job & { error?: string } & Record<string, unknown>;
const running = (r: Row) => r.status === 'queued' || r.status === 'processing';

export function Documents({ onOpen }: { onOpen: (i: Intent) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [doomed, setDoomed] = useState<Row>();
  const notify = useNotify();
  const load = () => get<{ requests: Row[] }>('/api/v1/requests').then((r) => setRows(r.requests)).catch(notify.fail);
  useEffect(() => { load(); }, []);
  const anyRunning = rows.some(running);
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [anyRunning]);

  const shown = rows.filter((r) => (filter === 'all' || r.status === filter) && r.filename.toLowerCase().includes(search.toLowerCase()));

  return (
    <Page title="Requests" subtitle="The last 100 API requests. Results are deleted automatically after the retention period." actions={<Button label="Refresh" onClick={load} />}>
      <HStack gap={3} vAlign="center" wrap="wrap">
        <TextInput label="Search by file name" isLabelHidden placeholder="Search by file name" startIcon="search" width={280} value={search} onChange={setSearch} hasClear />
        <SegmentedControl label="Status" value={filter} onChange={setFilter}>
          <SegmentedControlItem value="all" label="All" />
          <SegmentedControlItem value="complete" label="Complete" />
          <SegmentedControlItem value="processing" label="Processing" />
          <SegmentedControlItem value="failed" label="Failed" />
        </SegmentedControl>
      </HStack>
      <Table<Row> data={shown} idKey="request_id" hasHover
        emptyState={<EmptyState title="No documents match" isCompact />}
        columns={[
          { key: 'filename', header: 'File' },
          { key: 'kind', header: 'Task', renderCell: (r) => kindName[r.kind] },
          { key: 'status', header: 'Status', renderCell: (r) => <Status value={r.status} /> },
          { key: 'page_count', header: 'Pages' },
          { key: 'created_at', header: 'Created', renderCell: (r) => when(r.created_at) },
          { key: 'actions', header: '', renderCell: (r) => (
            <HStack gap={1} hAlign="end">
              <Button label="Open" size="sm" onClick={() => (r.kind === 'statement' ? go(`statements/${r.request_id}`) : r.kind === 'record' ? go(`doc/_/${r.request_id}`) : onOpen({ type: 'request', id: r.request_id, kind: r.kind }))} />
              <Button label="Delete" size="sm" variant="ghost" isDisabled={running(r)} onClick={() => setDoomed(r)} />
            </HStack>
          ) },
        ]} />
      <AlertDialog isOpen={!!doomed} onOpenChange={(o) => !o && setDoomed(undefined)} title="Delete this result?"
        description={`The uploaded file and results for ${doomed?.filename ?? ''} will be permanently removed.`} actionLabel="Delete"
        onAction={async () => {
          try { await del(`/api/v1/requests/${doomed!.request_id}`); notify.done('Deleted'); } catch (e) { notify.fail(e); }
          setDoomed(undefined);
          load();
        }} />
    </Page>
  );
}
