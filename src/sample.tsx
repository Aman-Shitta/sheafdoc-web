// Documents for the "Try a sample" menus. Files and their sources are in public/samples.
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu';

type Sample = { label: string; file: string };

const set = (name: string, simple: string, moderate: [string, string], complex: [string, string]): Sample[] => [
  { label: `Simple: ${simple}`, file: `${name}-simple.png` },
  { label: `Moderate: ${moderate[0]}`, file: `${name}-moderate.${moderate[1]}` },
  { label: `Complex: ${complex[0]}`, file: `${name}-complex.${complex[1]}` },
];

export const samples: Record<string, Sample[]> = {
  statement: set('bank-statement', '1 page', ['Dutch, 3 pages', 'pdf'], ['5 pages, several accounts', 'pdf']),
  invoice: set('invoice', '6 line items', ['15 line items', 'pdf'], ['mixed VAT rates', 'pdf']),
  receipt: set('receipt', 'clean', ['crumpled and stamped', 'jpg'], ['phone photo', 'jpg']),
  payslip: set('payslip', 'clean', ['three columns', 'pdf'], ['2 pages, unusual layout', 'pdf']),
  lab_report: set('lab-report', 'clean', ['noisy scan', 'jpg'], ['photo, in Spanish', 'jpg']),
};

async function load(file: string): Promise<File> {
  const res = await fetch(`/samples/${file}`);
  // An unknown path returns the app's HTML, so check what came back.
  if (!res.ok || res.headers.get('Content-Type')?.startsWith('text/html')) throw new Error(`Sample ${file} is missing from this build`);
  const blob = await res.blob();
  return new File([blob], file, { type: blob.type });
}

/** A "Try a sample" button that offers a simple, a moderate and a complex document. */
export function SampleMenu({ kind, onPick, onError, variant }: {
  kind: string; onPick: (file: File) => unknown; onError: (e: unknown) => void; variant?: 'ghost';
}) {
  const list = samples[kind];
  if (!list) return null;
  return (
    <DropdownMenu button={{ label: 'Try a sample', variant }}
      items={list.map((s) => ({ label: s.label, onClick: () => { load(s.file).then(onPick).catch(onError); } }))} />
  );
}
