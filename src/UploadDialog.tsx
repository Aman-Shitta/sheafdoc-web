import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { FileInput } from '@astryxdesign/core/FileInput';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { useState } from 'react';
import { postForm } from './api';
import { SampleMenu } from './sample';
import { useNotify } from './ui';

/** Upload one or more files to /api/v1/<endpoint>. Reports the new request ids. */
export function UploadDialog({ isOpen, onClose, endpoint, fields, title, subtitle, sample, onUploaded }: {
  isOpen: boolean; onClose: () => void; endpoint: string; fields?: Record<string, string>; title: string; subtitle: string;
  sample?: string; onUploaded: (ids: string[]) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const notify = useNotify();

  const upload = async (list: File[]) => {
    setBusy(true);
    const ids: string[] = [];
    for (const file of list) {
      const form = new FormData();
      form.set('file', file);
      for (const [k, v] of Object.entries(fields ?? {})) form.set(k, v);
      try {
        ids.push((await postForm<{ request_id: string }>(endpoint, form)).request_id);
      } catch (e) {
        notify.fail(new Error(`${file.name}: ${(e as Error).message}`));
      }
    }
    setBusy(false);
    if (!ids.length) return;
    setFiles([]);
    onClose();
    onUploaded(ids);
  };

  return (
    <Dialog isOpen={isOpen} onOpenChange={(o) => !o && onClose()} width={520} purpose="form">
      <VStack gap={4} padding={4}>
        <DialogHeader title={title} subtitle={subtitle} onOpenChange={(o) => !o && onClose()} />
        <FileInput label="Files" isLabelHidden mode="dropzone" isMultiple value={files} onChange={(f) => setFiles(f ? ([] as File[]).concat(f) : [])}
          accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff" />
        <HStack gap={2} hAlign="between">
          {sample ? <SampleMenu kind={sample} variant="ghost" onPick={(f) => upload([f])} onError={notify.fail} /> : <span />}
          <Button label={files.length > 1 ? `Upload ${files.length} files` : 'Upload'} variant="primary" isDisabled={!files.length} isLoading={busy} onClick={() => upload(files)} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
