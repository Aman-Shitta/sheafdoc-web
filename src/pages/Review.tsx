import { ArrowsUpDownIcon, CheckIcon } from '@heroicons/react/24/outline';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { BreadcrumbItem, Breadcrumbs } from '@astryxdesign/core/Breadcrumbs';
import { Button } from '@astryxdesign/core/Button';
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { Icon } from '@astryxdesign/core/Icon';
import { Layout, LayoutContent, LayoutHeader, LayoutPanel } from '@astryxdesign/core/Layout';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { ResizeHandle, useResizable } from '@astryxdesign/core/Resizable';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { pixel, proportional, Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useRef, useState } from 'react';
import { get, getBlob, postJSON, putJSON, type Block, type Ledger, type Statement, type Txn } from '../api';
import { FailedPages } from '../FailedPages';
import { PageView } from '../ResultView';
import { download, useNotify, when } from '../ui';
import { verdict } from './Statements';

type Row = Txn & Record<string, unknown>;

// Mirrors what the server accepts, so a typo is flagged before it is saved.
export const isAmount = (v: string) => v.trim() === '' || /^[(+-]?\$?-?(\d+|\d{1,3}(,\d{2,3})+)(\.\d{1,2})?\)?-?$/.test(v.replace(/\s/g, ''));
export const shown = (v: string) => (v === '' ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2 }));

/** An input that commits when you leave it or press Enter. */
export function Cell({ label, value, onCommit, onFocus, amount, placeholder, warn }: {
  label: string; value: string; onCommit: (v: string) => void; onFocus?: () => void; amount?: boolean; placeholder?: string; warn?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const bad = amount && !isAmount(draft);
  return (
    <TextInput label={label} isLabelHidden size="sm" width="100%" value={draft} onChange={setDraft} placeholder={placeholder}
      status={bad ? { type: 'error' } : warn ? { type: 'warning' } : undefined} onFocus={onFocus}
      onBlur={() => { if (!bad && draft !== value) onCommit(draft.trim()); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setDraft(value); }} />
  );
}

export function Review({ id }: { id: string }) {
  const [st, setSt] = useState<Statement>();
  const [ledger, setLedger] = useState<Ledger>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<'saved' | 'saving' | 'failed' | ''>('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(0);
  const [only, setOnly] = useState('all'); // all rows, or the rows of one page
  const [confirmReset, setConfirmReset] = useState(false);
  const [round, setRound] = useState(0); // bumped to poll again after a page retry
  const narrow = useMediaQuery('(max-width: 1100px)');
  const [showPage, setShowPage] = useState(false);
  const notify = useNotify();
  // Drag the divider to read small print; the page scales with the panel.
  const panel = useResizable({ defaultSize: Math.min(780, Math.max(420, Math.round(innerWidth * 0.39))), minSize: 320, maxSize: 1100 });
  const latest = useRef<Ledger>(undefined);
  const queue = useRef(Promise.resolve());

  const take = (l: Ledger) => { latest.current = l; setLedger(l); };

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => get<Statement>(`/api/v1/statements/${id}`).then((s) => {
      if (!live) return;
      setSt(s);
      if (s.status === 'complete') take(s as unknown as Ledger);
      else if (s.status !== 'failed') timer = setTimeout(poll, 1000);
    }).catch((e: Error) => live && setError(e.message));
    poll();
    return () => { live = false; clearTimeout(timer); };
  }, [id, round]);

  // Saves run one at a time; only the reply to the newest edit replaces the screen.
  const edit = (change: (l: Ledger) => Partial<Ledger>) => {
    const next = { ...latest.current!, ...change(latest.current!) };
    take(next);
    setSaving('saving');
    queue.current = queue.current.then(async () => {
      if (latest.current !== next) return;
      try {
        const saved = await putJSON<Ledger>(`/api/v1/statements/${id}`, next);
        if (latest.current === next) { take(saved); setSaving('saved'); }
      } catch (e) {
        setSaving('failed');
        notify.fail(e);
      }
    });
  };
  const patch = (rowID: string, values: Partial<Txn>) => edit((l) => ({ transactions: l.transactions.map((t) => (t.id === rowID ? { ...t, ...values } : t)) }));
  const remove = (rowID: string) => edit((l) => ({ transactions: l.transactions.filter((t) => t.id !== rowID) }));
  const insert = (after?: Txn) => {
    const row: Txn = { id: `new-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, page: after?.page ?? 0, block_id: '',
      date: after?.date ?? '', description: '', amount: '', balance: '', guessed: false, edited: true };
    setFilter('all');
    setSearch('');
    edit((l) => {
      const at = after ? l.transactions.findIndex((t) => t.id === after.id) + 1 : l.transactions.length;
      return { transactions: [...l.transactions.slice(0, at), row, ...l.transactions.slice(at)] };
    });
  };

  const select = (t: Txn) => {
    setSelected(t.id);
    const i = st?.pages?.findIndex((p) => p.page === t.page) ?? -1;
    if (t.block_id && i >= 0) setPage(i);
  };

  const exportAs = async (format: 'csv' | 'xlsx') => {
    try {
      await queue.current; // include edits still being saved
      download(`${st!.filename.replace(/\.[^.]+$/, '')}.${format}`, await getBlob(`/api/v1/statements/${id}/export?format=${format}`));
    } catch (e) { notify.fail(e); }
  };

  const crumbs = (
    <Breadcrumbs variant="supporting">
      <BreadcrumbItem href="#statements">Statements</BreadcrumbItem>
      <BreadcrumbItem isCurrent>{st?.filename ?? '…'}</BreadcrumbItem>
    </Breadcrumbs>
  );

  if (error || st?.status !== 'complete' || !st || !ledger) {
    return (
      <VStack gap={4} padding={6}>
        {crumbs}
        {error || st?.status === 'failed' ? (
          <Banner status="error" title="This statement could not be read" description={error || st?.error || ''} />
        ) : (
          <ProgressBar label={!st ? 'Loading' : st.status === 'queued' ? 'Waiting for a free worker' : `Reading page ${Math.min(st.pages_done + 1, st.page_count)} of ${st.page_count}`}
            value={st?.pages_done ?? 0} max={st?.page_count || 1} isIndeterminate={!st?.pages_done} />
        )}
      </VStack>
    );
  }

  const { check, transactions } = ledger;
  const [variant, label] = verdict({ status: 'complete', check: check.state, rows_to_review: check.rows_to_review, pages_done: 0, page_count: 0 });
  const flagged = (t: Txn) => !!t.issues?.length;
  const paged = (st.pages?.length ?? 0) > 1;
  const rows = transactions.filter((t) => (filter === 'all' || flagged(t)) && (only === 'all' || String(t.page) === only) && `${t.date} ${t.description} ${t.amount}`.toLowerCase().includes(search.toLowerCase()));
  const hasBalances = transactions.some((t) => t.balance !== '');
  const current = st.pages?.[page];
  // The selected row's own box when it is known, otherwise the whole table it came from.
  const chosen = transactions.find((t) => t.id === selected);
  const outline: Block[] = !chosen ? [] : chosen.bbox
    ? [{ id: chosen.id, page: chosen.page, block_type: 'Row', bbox: chosen.bbox, html: '', markdown: '' }]
    : (st.blocks ?? []).filter((b) => b.id === chosen.block_id);
  const marked = outline[0]?.id ?? '';

  const message = {
    balanced: check.rows_to_review
      ? ['warning', 'The totals match, but some rows still need a look', 'Open "To review" to see them.']
      : ['success', 'The totals match the printed balances', 'Dates and descriptions are not covered by this check, so spot-check them against the page.'],
    mismatch: ['error', Number(check.difference) ? `Off by ${shown(String(Math.abs(Number(check.difference))))}` : 'Some rows do not follow the running balance',
      'Look for a missing or misread row, or an amount recorded in the wrong direction.'],
    unverified: ['warning', 'The totals cannot be checked yet', 'Enter the opening and closing balance printed on the statement.'],
    empty: ['warning', 'No transaction table was found', 'Check that this is a bank statement and the scan is readable, or add rows by hand.'],
  }[check.state] as ['success' | 'warning' | 'error', string, string];

  const figure = (title: string, value: string) => (
    <VStack gap={0.5}>
      <Text type="supporting" color="secondary">{title}</Text>
      <Text type="label" hasTabularNumbers>{value}</Text>
    </VStack>
  );

  const pageView = current && (
    <VStack gap={2}>
      <PageView fill id={id} info={current} marked={marked ? [marked] : []} onMark={() => {}} blocks={outline.filter((b) => b.page === current.page)} />
      {st.pages!.length > 1 && (
        <HStack gap={2} vAlign="center" hAlign="center">
          <Button label="Previous" size="sm" isDisabled={page === 0} onClick={() => setPage(page - 1)} />
          <Text type="supporting">Page {page + 1} of {st.pages!.length}</Text>
          <Button label="Next" size="sm" isDisabled={page === st.pages!.length - 1} onClick={() => setPage(page + 1)} />
        </HStack>
      )}
      <Text type="supporting" color="secondary">{chosen && chosen.bbox && !chosen.bbox_exact ? 'The outline is approximate for this table. ' : ''}Click into a row to find it on the page. Drag the divider to resize.</Text>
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
                <Heading level={1}>{st.filename}</Heading>
                <HStack gap={2} vAlign="center"><StatusDot variant={variant} label={label} /><Text>{label}</Text></HStack>
              </HStack>
              <HStack gap={2} vAlign="center">
                <Text type="supporting" color="secondary">{saving === 'saving' ? 'Saving…' : saving === 'saved' ? 'All changes saved' : saving === 'failed' ? 'Not saved' : `Kept until ${when(st.expires_at)}`}</Text>
                {narrow && <Button label={showPage ? 'Hide page' : 'Show page'} onClick={() => setShowPage(!showPage)} />}
                <Button label="Undo all edits" variant="ghost" isDisabled={!transactions.some((t) => t.edited) && saving === ''} onClick={() => setConfirmReset(true)} />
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
          <LayoutPanel resizable={panel.props} padding={4} label="Statement page">{pageView}</LayoutPanel>
          <ResizeHandle resizable={panel.props} hasDivider label="Resize the statement page" />
        </HStack>
      )}
      content={
        <LayoutContent padding={5}>
          <VStack gap={4}>
            {narrow && showPage && pageView}
            <FailedPages requestId={id} pages={st.failed_pages} discardsEdits
              onRetried={() => { setSt(undefined); setLedger(undefined); setSaving(''); setSelected(''); setRound((r) => r + 1); }} />
            <HStack gap={5} vAlign="end" wrap="wrap">
              <VStack gap={0.5}>
                <Text type="supporting" color="secondary">Opening balance</Text>
                <Cell label="Opening balance" amount placeholder="Not found" value={ledger.opening_balance} onCommit={(v) => edit(() => ({ opening_balance: v }))} />
              </VStack>
              {figure('Money in', shown(check.money_in))}
              {figure('Money out', shown(check.money_out))}
              {figure('Calculated closing', shown(check.computed_closing))}
              <VStack gap={0.5}>
                <Text type="supporting" color="secondary">Printed closing</Text>
                <Cell label="Printed closing balance" amount placeholder="Not found" value={ledger.closing_balance} onCommit={(v) => edit(() => ({ closing_balance: v }))} />
              </VStack>
              {figure('Difference', shown(check.difference))}
            </HStack>
            <VStack gap={0.5}>
              <HStack gap={2} vAlign="center">
                <StatusDot variant={message[0] === 'success' ? 'success' : message[0]} label={message[1]} />
                <Text type="label">{message[1]}</Text>
              </HStack>
              <Text type="supporting" color="secondary">{message[2]}</Text>
            </VStack>
            <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
              <HStack gap={3} vAlign="center" wrap="wrap">
                <SegmentedControl label="Rows" value={filter} onChange={setFilter}>
                  <SegmentedControlItem value="all" label={`All (${transactions.length})`} />
                  <SegmentedControlItem value="review" label={`To review (${check.rows_to_review})`} />
                </SegmentedControl>
                {paged && (
                  <Selector label="Page" isLabelHidden size="sm" width={150} value={only}
                    options={[{ value: 'all', label: 'All pages' }, ...st.pages!.map((p, i) => ({ value: String(p.page), label: `Page ${i + 1}` }))]}
                    onChange={(v) => { setOnly(v ?? 'all'); const i = st.pages!.findIndex((p) => String(p.page) === v); if (i >= 0) setPage(i); }} />
                )}
                <TextInput label="Search transactions" isLabelHidden placeholder="Search transactions" startIcon="search" width={240} value={search} onChange={setSearch} hasClear />
              </HStack>
              <Button label="Add row" onClick={() => insert()} />
            </HStack>
            <Table<Row> data={rows as Row[]} idKey="id" density="compact" verticalAlign="top"
              emptyState={<EmptyState title={filter === 'review' ? 'Nothing left to review' : 'No transactions'} isCompact />}
              columns={[
                ...(paged ? [{ key: 'page', header: 'Page', width: pixel(70), renderCell: (t: Row) => (t.block_id ? (st.pages!.findIndex((p) => p.page === t.page) + 1 || '—') : '—') }] : []),
                { key: 'date', header: 'Date', width: pixel(136), renderCell: (t) => <Cell label="Date" value={t.date} onFocus={() => select(t)} onCommit={(v) => patch(t.id, { date: v })} /> },
                { key: 'description', header: 'Description', width: proportional(1, { minWidth: 220 }), renderCell: (t) => (
                  <VStack gap={1}>
                    <Cell label="Description" value={t.description} onFocus={() => select(t)} onCommit={(v) => patch(t.id, { description: v })} />
                    {flagged(t) && (
                      <HStack gap={2} vAlign="center">
                        <StatusDot variant="warning" label="Needs review" />
                        <Text type="supporting">{t.issues!.join('. ')}{t.unread ? ` (page shows "${t.unread}")` : ''}</Text>
                      </HStack>
                    )}
                  </VStack>
                ) },
                { key: 'amount', header: 'Amount', width: pixel(140), align: 'end', renderCell: (t) => (
                  <Cell label="Amount" amount warn={t.amount === ''} value={t.amount} onFocus={() => select(t)} onCommit={(v) => patch(t.id, { amount: v })} />
                ) },
                ...(hasBalances ? [{ key: 'balance', header: 'Balance', width: pixel(140), align: 'end' as const, renderCell: (t: Row) => (
                  <Cell label="Balance" amount value={t.balance} onFocus={() => select(t)} onCommit={(v) => patch(t.id, { balance: v })} />
                ) }] : []),
                { key: 'actions', header: '', width: pixel(120), align: 'end', renderCell: (t) => (
                  <HStack gap={0.5} hAlign="end">
                    {t.guessed && <Button label="Direction is correct" tooltip="Direction is correct" isIconOnly size="sm" variant="ghost" icon={<Icon icon={CheckIcon} size="sm" />} onClick={() => patch(t.id, { guessed: false })} />}
                    <Button label="Switch money in and out" tooltip="Switch money in and out" isIconOnly size="sm" variant="ghost" isDisabled={!Number(t.amount.replace(/,/g, ''))}
                      icon={<Icon icon={ArrowsUpDownIcon} size="sm" />} onClick={() => patch(t.id, { amount: t.amount.startsWith('-') ? t.amount.slice(1) : `-${t.amount}` })} />
                    <MoreMenu size="sm" label="Row actions" items={[
                      { label: 'Insert row below', onClick: () => insert(t) },
                      { label: 'Delete row', onClick: () => remove(t.id) },
                    ]} />
                  </HStack>
                ) },
              ]} />
            {st.model_credit && <Text type="supporting" color="secondary">{st.model_credit}</Text>}
          </VStack>
          <AlertDialog isOpen={confirmReset} onOpenChange={setConfirmReset} title="Undo all edits?"
            description="Every correction, added row and deleted row is discarded, and the statement goes back to what was read from the page." actionLabel="Undo edits"
            onAction={async () => {
              setConfirmReset(false);
              try { await queue.current; take(await postJSON<Ledger>(`/api/v1/statements/${id}/reset`, {})); setSaving(''); } catch (e) { notify.fail(e); }
            }} />
        </LayoutContent>
      } />
  );
}
