import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { Layout, LayoutContent, LayoutHeader } from '@astryxdesign/core/Layout';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Text } from '@astryxdesign/core/Text';
import { useToast } from '@astryxdesign/core/Toast';
import type { ReactNode } from 'react';

export function Page({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <Layout height="fill"
      header={
        <LayoutHeader hasDivider padding={4}>
          <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
            <VStack gap={0.5}>
              <Heading level={1}>{title}</Heading>
              {subtitle && <Text color="secondary">{subtitle}</Text>}
            </VStack>
            {actions && <HStack gap={2}>{actions}</HStack>}
          </HStack>
        </LayoutHeader>
      }
      content={<LayoutContent padding={6}><VStack gap={5}>{children}</VStack></LayoutContent>} />
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <VStack gap={1}>
      <Text type="supporting" color="secondary">{label}</Text>
      <Heading level={2} accessibilityLevel={3}>{value}</Heading>
      {hint && <Text type="supporting" color="secondary">{hint}</Text>}
    </VStack>
  );
}

const states: Record<string, ['success' | 'warning' | 'error' | 'accent' | 'neutral', string]> = {
  complete: ['success', 'Complete'], processing: ['accent', 'Processing'], queued: ['neutral', 'Queued'], failed: ['error', 'Failed'],
  Active: ['success', 'Active'], Suspended: ['error', 'Suspended'],
};

export function Status({ value }: { value: string }) {
  const [variant, label] = states[value] ?? ['neutral', value];
  return (
    <HStack gap={2} vAlign="center">
      <StatusDot variant={variant} label={label} isPulsing={value === 'processing'} />
      <Text>{label}</Text>
    </HStack>
  );
}

export function useNotify() {
  const toast = useToast();
  return {
    done: (body: string) => toast({ body }),
    fail: (e: unknown) => toast({ body: (e as Error).message, type: 'error' }),
  };
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const notify = useNotify();
  return <Button label={label} size="sm" onClick={() => navigator.clipboard.writeText(text).then(() => notify.done('Copied'), notify.fail)} />;
}

export const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const pretty = (v: unknown) => JSON.stringify(v, null, 2);

export function download(name: string, body: string | Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body]));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const kindName: Record<string, string> = { convert: 'Convert', extract: 'Extract', statement: 'Statement', record: 'Reviewed document' };
