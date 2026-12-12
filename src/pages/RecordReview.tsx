import { ArrowsUpDownIcon } from '@heroicons/react/24/outline';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { BreadcrumbItem, Breadcrumbs } from '@astryxdesign/core/Breadcrumbs';
import { Button } from '@astryxdesign/core/Button';
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { Layout, LayoutContent, LayoutHeader, LayoutPanel } from '@astryxdesign/core/Layout';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { ResizeHandle, useResizable } from '@astryxdesign/core/Resizable';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { pixel, proportional, Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { Icon } from '@astryxdesign/core/Icon';
import { useEffect, useRef, useState } from 'react';
import { get, getBlob, loadTypes, postJSON, putJSON, title, type Block, type RecordData, type RecordType, type RecordView, type Row } from '../api';
import { FailedPages } from '../FailedPages';
import { PageView } from '../ResultView';
import { download, useNotify, when } from '../ui';
import { Cell } from './Review';
import { stateDot } from './Records';

const numeric = (p: any) => [p?.type].flat().some((t) => t === 'number' || t === 'integer');
const dotFor = (status: string): 'success' | 'error' | 'neutral' => (status === 'ok' ? 'success' : status === 'mismatch' ? 'error' : 'neutral');

/** What a typed value means for a field: undefined removes it, null means it cannot be used. */
function parse(p: any, v: string): string | number | undefined | null {
  if (v === '') return undefined;
  if (!numeric(p)) return v;
  const n = Number(v.replace(/[,$\s]/g, '').replace(/^\((.*)\)$/, '-$1'));
  return Number.isFinite(n) ? n : null;
}

export function RecordReview({ id }: { id: string }) {
  const [view, setView] = useState<RecordView>();
  const [info, setInfo] = useState<RecordType>();
  const [data, setData] = useState<RecordData>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<'saved' | 'saving' | 'failed' | ''>('');
  const [sel, setSel] = useState('');
  const [page, setPage] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [round, setRound] = useState(0); // bumped to poll again after a page retry
  const [showPage, setShowPage] = useState(false);
  const narrow = useMediaQuery('(max-width: 1100px)');
  const panel = useResizable({ defaultSize: Math.min(760, Math.max(420, Math.round(innerWidth * 0.36))), minSize: 320, maxSize: 1100 });
  const notify = useNotify();
  const latest = useRef<RecordData>(undefined);
  const queue = useRef(Promise.resolve());

  const take = (v: RecordView) => { setView(v); latest.current = v.data; setData(v.data); };

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => get<RecordView>(`/api/v1/records/${id}`).then(async (v) => {
      if (!live) return;
      setView(v);
      if (v.status === 'complete') { setInfo((await loadTypes()).find((t) => t.key === v.type)); take(v); }
      else if (v.status !== 'failed') timer = setTimeout(poll, 1000);
    }).catch((e: Error) => live && setError(e.message));
    poll();
    return () => { live = false; clearTimeout(timer); };
  }, [id, round]);

  // Saves run one at a time; only the reply to the newest edit replaces the screen.
  const edit = (change: (d: RecordData) => RecordData) => {
    const next = change(latest.current!);
    latest.current = next;
    setData(next);
    setSaving('saving');
    queue.current = queue.current.then(async () => {
      if (latest.current !== next) return;
      try {
        const saved = await putJSON<RecordView>(`/api/v1/records/${id}`, { data: next });
        if (latest.current === next) { setView(saved); latest.current = saved.data; setData(saved.data); setSaving('saved'); }
      } catch (e) {
        setSaving('failed');
        notify.fail(e);
      }
    });
  };
  const setField = (key: string, p: any, v: string) => {
    const value = parse(p, v);
    if (value === null) return;
    edit((d) => { const n = { ...d }; if (value === undefined) delete n[key]; else n[key] = value; return n; });
  };
  const setCell = (list: string, rowId: string, col: string, p: any, v: string) => {
    const value = parse(p, v);
    if (value === null) return;
    edit((d) => ({ ...d, [list]: ((d[list] as Row[]) ?? []).map((r) => {
      if (r._id !== rowId) return r;
      const n = { ...r };
      if (value === undefined) delete n[col]; else n[col] = value;
      return n;
    }) }));
  };
  const addRow = (list: string, after?: string) => {
    const row = { _id: `new-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` } as Row;
    edit((d) => {
      const rows = [...((d[list] as Row[]) ?? [])];
      rows.splice(after ? rows.findIndex((r) => r._id === after) + 1 : rows.length, 0, row);
      return { ...d, [list]: rows };
    });
  };
  const removeRow = (list: string, rowId: string) => edit((d) => ({ ...d, [list]: ((d[list] as Row[]) ?? []).filter((r) => r._id !== rowId) }));

  const exportAs = async (format: 'csv' | 'xlsx') => {
    try {
      await queue.current;
      download(`${view!.filename.replace(/\.[^.]+$/, '')}.${format}`, await getBlob(`/api/v1/records/${id}/export?format=${format}`));
    } catch (e) { notify.fail(e); }
  };

  const crumbs = (
    <Breadcrumbs variant="supporting">
      <BreadcrumbItem href={`#doc/${view?.type ?? ''}`}>{view ? `${view.type_name}s` : 'Documents'}</BreadcrumbItem>
      <BreadcrumbItem isCurrent>{view?.filename ?? '…'}</BreadcrumbItem>
    </Breadcrumbs>
  );

  if (error || view?.status === 'failed' || !view || view.status !== 'complete' || !data || !info || !view.check) {
    return (
      <VStack gap={4} padding={6}>
        {crumbs}
        {error || view?.status === 'failed' ? (
          <Banner status="error" title="This document could not be read" description={error || view?.error || ''} />
        ) : (
          <ProgressBar label={!view ? 'Loading' : view.status === 'queued' ? 'Waiting for a free worker' : `Reading page ${Math.min(view.pages_done + 1, view.page_count)} of ${view.page_count}`}
            value={view?.pages_done ?? 0} max={view?.page_count || 1} isIndeterminate={!view?.pages_done} />
        )}
      </VStack>
    );
  }

  const props = info.schema.properties;
  const details = Object.entries(props).filter(([, p]) => ![p.type].flat().includes('array'));
  const lists = Object.entries(props).filter(([, p]) => [p.type].flat().includes('array'));
  const check = view.check;
  const cites = view.citations ?? { fields: {}, unverified: [] };
  const [variant, label] = stateDot({ status: 'complete', state: check.state, headline: check.headline, pages_done: 0, page_count: 0 });
  const missing = (path: string, value: unknown) => value !== undefined && value !== '' && (view.unverified_paths ?? []).includes(path);

  // The selected row's own box when known, otherwise the block that holds the value.
  const outlineFor = (selection: string): Block[] => {
    const [kind, ref] = [selection.slice(0, selection.indexOf(':')), selection.slice(selection.indexOf(':') + 1)];
    const box = kind === 'row' ? view.boxes?.[ref] : undefined;
    if (box) return [{ id: ref, page: box.page, block_type: 'Row', bbox: box.bbox, html: '', markdown: '' }];
    const paths = kind === 'row'
      ? lists.flatMap(([key, p]) => ((data[key] as Row[]) ?? []).flatMap((r, i) => (r._id === ref ? Object.keys(p.items.properties).map((c) => `${key}[${i}].${c}`) : [])))
      : [ref];
    const blockId = paths.map((x) => cites.fields[x]?.[0]).find(Boolean);
    return (view.blocks ?? []).filter((b) => b.id === blockId);
  };
  const outline = outlineFor(sel);
  const marked = outline[0]?.id ?? '';
  const current = view.pages?.[page];
  // Selecting a value also turns to the page it is on.
  const choose = (value: string) => {
    setSel(value);
    const i = view.pages?.findIndex((p) => p.page === outlineFor(value)[0]?.page) ?? -1;
    if (i >= 0) setPage(i);
  };

  const pageView = current && (
    <VStack gap={2}>
      <PageView fill id={id} info={current} marked={marked ? [marked] : []} onMark={() => {}} blocks={outline.filter((b) => b.page === current.page)} />
      {view.pages!.length > 1 && (
        <HStack gap={2} vAlign="center" hAlign="center">
          <Button label="Previous" size="sm" isDisabled={page === 0} onClick={() => setPage(page - 1)} />
          <Text type="supporting">Page {page + 1} of {view.pages!.length}</Text>
          <Button label="Next" size="sm" isDisabled={page === view.pages!.length - 1} onClick={() => setPage(page + 1)} />
        </HStack>
      )}
      <Text type="supporting" color="secondary">Click into a value to find it on the page. Drag the divider to resize.</Text>
    </VStack>
  );

  return (
    <Layout height="fill"
      header={
        <LayoutHeader hasDivider padding={4}>
          <VStack gap={2}>
            {crumbs}
            <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
              <HStack gap={3} vAlign="center" wrap="wrap">
                <Heading level={1}>{view.filename}</Heading>
                <HStack gap={2} vAlign="center"><StatusDot variant={variant} label={label} /><Text>{label}</Text></HStack>
              </HStack>
              <HStack gap={2} vAlign="center">
                <Text type="supporting" color="secondary">{saving === 'saving' ? 'Saving…' : saving === 'saved' ? 'All changes saved' : saving === 'failed' ? 'Not saved' : `Kept until ${when(view.expires_at)}`}</Text>
                {narrow && <Button label={showPage ? 'Hide page' : 'Show page'} onClick={() => setShowPage(!showPage)} />}
                <Button label="Undo all edits" variant="ghost" isDisabled={saving === ''} onClick={() => setConfirmReset(true)} />
                <DropdownMenu button={{ label: 'Export', variant: 'primary' }} items={[
                  { label: 'Excel (.xlsx)', onClick: () => exportAs('xlsx') },
                  { label: 'CSV', onClick: () => exportAs('csv') },
                ]} />
              </HStack>
            </HStack>
          </VStack>
        </LayoutHeader>
      }
      start={narrow ? undefined : (
        <HStack height="100%">
          <LayoutPanel resizable={panel.props} padding={4} label="Document page">{pageView}</LayoutPanel>
          <ResizeHandle resizable={panel.props} hasDivider label="Resize the document page" />
        </HStack>
      )}
      content={
        <LayoutContent padding={5}>
          <VStack gap={5}>
            {narrow && showPage && pageView}
            <FailedPages requestId={id} pages={view.failed_pages} discardsEdits
              onRetried={() => { setView(undefined); setData(undefined); setSaving(''); setSel(''); setRound((r) => r + 1); }} />
            {check.checks.length > 0 && (
              <VStack gap={2}>
                <Heading level={3}>Checks</Heading>
                {check.checks.map((c) => (
                  <HStack key={c.name} gap={2} vAlign="center" wrap="wrap">
                    <StatusDot variant={dotFor(c.status)} label={c.status} />
                    <Text type="label">{c.name}</Text>
                    <Text type="supporting" color="secondary">{c.detail}</Text>
                  </HStack>
                ))}
                {check.state === 'ok' && <Text type="supporting" color="secondary">These checks catch numbers that do not agree. They cannot tell whether a name or date was read correctly, so spot-check those against the page.</Text>}
                {info.key === 'lab_report' && <Text type="supporting" color="secondary">Values are copied from the report for review. This is not a diagnosis; a clinician should interpret results.</Text>}
              </VStack>
            )}
            <VStack gap={3}>
              <Heading level={3}>Details</Heading>
              <Grid columns={{ minWidth: 240, max: 3 }} gap={4}>
                {details.map(([key, p]) => {
                  const value = data[key] === undefined ? '' : String(data[key]);
                  return (
                    <VStack key={key} gap={1}>
                      <Text type="supporting" color="secondary">{title(key)}</Text>
                      <Cell label={title(key)} amount={numeric(p)} value={value} warn={missing(key, data[key])} placeholder="Not found"
                        onFocus={() => choose(`field:${key}`)} onCommit={(v) => setField(key, p, v)} />
                      {missing(key, data[key]) && <Text type="supporting" color="secondary">Not found word for word on the page</Text>}
                    </VStack>
                  );
                })}
              </Grid>
            </VStack>
            {lists.map(([key, p]) => {
              const cols = Object.entries<any>(p.items.properties);
              // Notes sit under the column that names the row, not under a narrow group heading.
              const nameCol = (cols.find(([c]) => c === 'name') ?? cols.find(([c]) => c === 'description') ?? cols[0])[0];
              const tight = cols.length > 4;
              const rows = (data[key] as Row[]) ?? [];
              return (
                <VStack key={key} gap={3}>
                  <HStack gap={3} hAlign="between" vAlign="center">
                    <Heading level={3}>{title(key)} ({rows.length})</Heading>
                    <Button label="Add row" size="sm" onClick={() => addRow(key)} />
                  </HStack>
                  <Table<Row> data={rows} idKey="_id" density="compact" verticalAlign="top"
                    emptyState={<EmptyState title={`No ${title(key).toLowerCase()} were read`} isCompact />}
                    columns={[
                      ...cols.map(([col, cp]) => ({
                        key: col, header: title(col), width: numeric(cp) ? pixel(tight ? 100 : 130) : col === nameCol ? proportional(2, { minWidth: 160 }) : proportional(1, { minWidth: tight ? 90 : 160 }), align: numeric(cp) ? 'end' as const : undefined,
                        renderCell: (r: Row) => {
                          const index = rows.findIndex((x) => x._id === r._id);
                          const issues = col === nameCol ? check.issues[r._id] ?? [] : [];
                          return (
                            <VStack gap={1}>
                              <Cell label={`${title(col)}, row ${index + 1}`} amount={numeric(cp)} value={r[col] === undefined ? '' : String(r[col])}
                                warn={missing(`${key}[${index}].${col}`, r[col])} onFocus={() => choose(`row:${r._id}`)} onCommit={(v) => setCell(key, r._id, col, cp, v)} />
                              {issues.map((i) => (
                                <HStack key={i.text} gap={2} vAlign="center">
                                  <StatusDot variant={i.level === 'warn' ? 'warning' : 'neutral'} label={i.level === 'warn' ? 'Needs review' : 'Note'} />
                                  <Text type="supporting">{i.text}</Text>
                                </HStack>
                              ))}
                            </VStack>
                          );
                        },
                      })),
                      { key: 'actions', header: '', width: pixel(80), align: 'end' as const, renderCell: (r: Row) => (
                        <MoreMenu size="sm" label="Row actions" items={[
                          { label: 'Insert row below', onClick: () => addRow(key, r._id) },
                          { label: 'Delete row', onClick: () => removeRow(key, r._id) },
                        ]} />
                      ) },
                    ]} />
                </VStack>
              );
            })}
            {view.model_credit && <Text type="supporting" color="secondary">{view.model_credit}</Text>}
          </VStack>
          <AlertDialog isOpen={confirmReset} onOpenChange={setConfirmReset} title="Undo all edits?"
            description="Every correction, added row and deleted row is discarded, and the document goes back to what was read from the page." actionLabel="Undo edits"
            onAction={async () => {
              setConfirmReset(false);
              try { await queue.current; take(await postJSON<RecordView>(`/api/v1/records/${id}/reset`, {})); setSaving(''); } catch (e) { notify.fail(e); }
            }} />
        </LayoutContent>
      } />
  );
}
