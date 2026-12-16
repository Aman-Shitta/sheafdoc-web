import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Link } from '@astryxdesign/core/Link';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { pixel, proportional, Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { go } from '../App';
import { del, get, getBlob, loadTypes, postForm, type RecordItem, type RecordType } from '../api';
import { samples } from '../sample';
import { UploadDialog } from '../UploadDialog';
import { download, Page, useNotify, when } from '../ui';

type Row = RecordItem & Record<string, unknown>;
const running = (r: RecordItem) => r.status === 'queued' || r.status === 'processing';
const needsWork = (r: RecordItem) => r.status === 'failed' || (r.status === 'complete' && (r.state !== 'ok' || !!r.to_review));

export function stateDot(r: Pick<RecordItem, 'status' | 'state' | 'headline' | 'pages_done' | 'page_count'>): ['success' | 'warning' | 'error' | 'accent' | 'neutral', string] {
  if (r.status === 'queued') return ['neutral', 'Waiting'];
  if (r.status === 'processing') return ['accent', `Reading ${r.pages_done} of ${r.page_count}`];
  if (r.status === 'failed') return ['error', 'Could not read'];
  const label = r.headline ?? '';
  if (r.state === 'mismatch') return ['error', label];
  if (r.state === 'ok') return [label.includes('to check') ? 'warning' : 'success', label];
  return ['warning', label];
}

export function Records({ type }: { type: string }) {
  const [info, setInfo] = useState<RecordType>();
  const [rows, setRows] = useState<Row[]>();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [doomed, setDoomed] = useState<Row>();
  const notify = useNotify();
  const load = () => get<{ documents: Row[] }>(`/api/v1/records?type=${type}`).then((r) => setRows(r.documents)).catch(notify.fail);
  useEffect(() => { setRows(undefined); setFilter('all'); load(); loadTypes().then((t) => setInfo(t.find((x) => x.key === type))).catch(notify.fail); }, [type]);
  const anyRunning = rows?.some(running);
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [anyRunning, type]);

  const shown = (rows ?? []).filter((r) => (filter === 'all' || (filter === 'review' ? needsWork(r) : !needsWork(r) && !running(r)))
    && r.filename.toLowerCase().includes(search.toLowerCase()));
  const count = (rows ?? []).filter(needsWork).length;
  const name = info?.name ?? 'Documents';
  // Exports what the filter and search are showing.
  const exportShown = async () => {
    try {
      download(`${type}s.xlsx`, await getBlob(`/api/v1/records/export?type=${type}&ids=${shown.map((r) => r.request_id).join(',')}`));
    } catch (e) { notify.fail(e); }
  };

  return (
    <Page title={`${name}s`} subtitle={info?.description ?? ''} actions={<HStack gap={2}>
      {!!rows?.length && <Button label={`Export ${shown.length} to Excel`} isDisabled={!shown.length} clickAction={exportShown} />}
      <Button label="Upload" variant="primary" onClick={() => setUploading(true)} />
    </HStack>}>
      {rows?.length === 0 ? (
        <EmptyState title={`Upload your first ${name.toLowerCase()}`}
          description="Every value is read, checked, and shown next to the page so you can correct it, then export to Excel or CSV."
          actions={<HStack gap={2}><Button label="Upload" variant="primary" onClick={() => setUploading(true)} />
            <Button label="Try a sample" clickAction={async () => {
              const form = new FormData();
              form.set('type', type);
              form.set('file', await samples[type]());
              try { go(`doc/${type}/${(await postForm<{ request_id: string }>('/api/v1/records', form)).request_id}`); } catch (e) { notify.fail(e); }
            }} /></HStack>} />
      ) : (
        <VStack gap={3}>
          <HStack gap={3} vAlign="center" wrap="wrap">
            <SegmentedControl label="Show" value={filter} onChange={setFilter}>
              <SegmentedControlItem value="all" label="All" />
              <SegmentedControlItem value="review" label={`Needs review (${count})`} />
              <SegmentedControlItem value="done" label="Looks right" />
            </SegmentedControl>
            <TextInput label="Search by file name" isLabelHidden placeholder="Search by file name" startIcon="search" width={280} value={search} onChange={setSearch} hasClear />
          </HStack>
          <Table<Row> data={shown} idKey="request_id" hasHover emptyState={<EmptyState title={rows ? 'Nothing matches' : 'Loading'} isCompact />}
            columns={[
              { key: 'filename', header: 'Document', width: proportional(3), renderCell: (r) => <Link href={`#doc/${type}/${r.request_id}`}>{r.filename}</Link> },
              { key: 'state', header: 'Check', width: proportional(3), renderCell: (r) => {
                const [variant, label] = stateDot(r);
                return <HStack gap={2} vAlign="center"><StatusDot variant={variant} label={label} isPulsing={r.status === 'processing'} /><Text>{label}</Text></HStack>;
              } },
              { key: 'rows', header: 'Rows', width: pixel(80), align: 'end', renderCell: (r) => r.rows ?? '—' },
              { key: 'page_count', header: 'Pages', width: pixel(80), align: 'end' },
              { key: 'created_at', header: 'Uploaded', width: proportional(2), renderCell: (r) => when(r.created_at) },
              { key: 'actions', header: '', width: pixel(120), align: 'end', renderCell: (r) => <Button label="Delete" size="sm" variant="ghost" isDisabled={running(r)} onClick={() => setDoomed(r)} /> },
            ]} />
        </VStack>
      )}
      <UploadDialog isOpen={uploading} onClose={() => setUploading(false)} endpoint="/api/v1/records" fields={{ type }} title={`Upload ${name.toLowerCase()}s`}
        subtitle="PDF, or a photo or scan of each page." sample={samples[type]}
        onUploaded={(ids) => (ids.length === 1 ? go(`doc/${type}/${ids[0]}`) : load())} />
      <AlertDialog isOpen={!!doomed} onOpenChange={(o) => !o && setDoomed(undefined)} title="Delete this document?"
        description={`The file, its values and your corrections for ${doomed?.filename ?? ''} will be permanently removed.`} actionLabel="Delete"
        onAction={async () => {
          try { await del(`/api/v1/requests/${doomed!.request_id}`); notify.done('Deleted'); } catch (e) { notify.fail(e); }
          setDoomed(undefined);
          load();
        }} />
    </Page>
  );
}
