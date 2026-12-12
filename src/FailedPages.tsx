import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { useState } from 'react';
import { postJSON, type FailedPage } from './api';
import { useNotify } from './ui';

/** Pages that could not be read, each with a button to read it again with more room. */
export function FailedPages({ requestId, pages, discardsEdits, onRetried }: {
  requestId: string; pages?: FailedPage[]; discardsEdits?: boolean; onRetried: () => void;
}) {
  const [asking, setAsking] = useState<number>();
  const [busy, setBusy] = useState(false);
  const notify = useNotify();
  if (!pages?.length) return null;

  const retry = async (page: number) => {
    setBusy(true);
    try {
      await postJSON(`/api/v1/requests/${requestId}/pages/${page}/retry`, {});
      onRetried();
    } catch (e) { notify.fail(e); }
    setBusy(false);
  };

  return (
    <VStack gap={2}>
      {pages.map((p) => (
        <Banner key={p.page} status="warning" title={`Page ${p.page + 1} could not be read`}
          description={`${p.error}. The other pages are complete; nothing from this page is included.`}
          endContent={<HStack><Button label={`Retry page ${p.page + 1}`} size="sm" isLoading={busy} onClick={() => (discardsEdits ? setAsking(p.page) : retry(p.page))} /></HStack>} />
      ))}
      <AlertDialog isOpen={asking !== undefined} onOpenChange={(o) => !o && setAsking(undefined)} title="Retry and replace your edits?"
        description="Adding a page reads the whole document's values again, so corrections you made on this screen are replaced. Export them first if you need them."
        actionLabel="Retry" onAction={() => { const p = asking!; setAsking(undefined); retry(p); }} />
    </VStack>
  );
}
