import { ArrowRightStartOnRectangleIcon, BanknotesIcon, BeakerIcon, BookOpenIcon, ChartBarIcon, CircleStackIcon, CurrencyDollarIcon, DocumentTextIcon, HeartIcon, KeyIcon, MoonIcon, ReceiptPercentIcon, ShoppingBagIcon, SunIcon, TableCellsIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import { AppShell } from '@astryxdesign/core/AppShell';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Text } from '@astryxdesign/core/Text';
import { Icon } from '@astryxdesign/core/Icon';
import { Theme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { useEffect, useState } from 'react';
import { get, getKey, loadTypes, setKey, type Account, type Health, type RecordType } from './api';
import { Chunks } from './pages/Chunks';
import { Customers } from './pages/Customers';
import { Docs } from './pages/Docs';
import { Documents } from './pages/Documents';
import { Keys } from './pages/Keys';
import { KnowledgeBases } from './pages/KnowledgeBases';
import { Overview } from './pages/Overview';
import { Playground, type Intent } from './pages/Playground';
import { RecordReview } from './pages/RecordReview';
import { Records } from './pages/Records';
import { Review } from './pages/Review';
import { Schemas } from './pages/Schemas';
import { SignIn } from './pages/SignIn';
import { Statements } from './pages/Statements';

const nav = [
  { title: 'Work', items: [['statements', 'Bank statements', BanknotesIcon]] },
  { title: 'Knowledge', items: [['kb', 'Knowledge bases', CircleStackIcon]] },
  { title: 'Account', items: [['usage', 'Usage', ChartBarIcon]] },
  { title: 'Developer API', items: [['playground', 'Playground', BeakerIcon], ['documents', 'Requests', DocumentTextIcon], ['schemas', 'Schemas', TableCellsIcon], ['keys', 'API keys', KeyIcon], ['docs', 'API reference', BookOpenIcon]] },
  { title: 'Operator', items: [['customers', 'Customers', UserGroupIcon]] },
] as const;
const routes: string[] = [...nav.flatMap((s) => s.items.map((i) => i[0])), 'doc'];
const typeIcons: Record<string, typeof HeartIcon> = { lab_report: HeartIcon, invoice: ReceiptPercentIcon, receipt: ShoppingBagIcon, payslip: CurrencyDollarIcon };
// #page, #statements/<id>, #doc/<type> or #doc/<type>/<id>
const fromURL = () => (routes.includes(location.hash.slice(1).split('/')[0]) ? location.hash.slice(1) : 'statements');

export const go = (page: string) => { location.hash = page; };

export function App() {
  const [mode, setMode] = useState<'light' | 'dark'>(() =>
    (localStorage.getItem('paperlane.mode') as 'light' | 'dark') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const toggle = () => {
    const next = mode === 'dark' ? 'light' : 'dark';
    localStorage.setItem('paperlane.mode', next);
    setMode(next);
  };
  return (
    <Theme theme={neutralTheme} mode={mode}>
      <Shell mode={mode} onToggle={toggle} />
    </Theme>
  );
}

function Shell({ mode, onToggle }: { mode: string; onToggle: () => void }) {
  const [route, setPage] = useState(fromURL);
  const [page, record, doc, part] = route.split('/'); // record: a statement id, or a document type
  const [types, setTypes] = useState<RecordType[]>([]);
  const [signedIn, setSignedIn] = useState(!!getKey());
  const [intent, setIntent] = useState<Intent>(null);
  const [health, setHealth] = useState<Health>();
  const [name, setName] = useState('');

  useEffect(() => {
    const onHash = () => setPage(fromURL());
    addEventListener('hashchange', onHash);
    const check = () => fetch('/health').then((r) => r.json()).then(setHealth).catch(() => setHealth(undefined));
    check();
    const timer = setInterval(check, 30_000);
    return () => { removeEventListener('hashchange', onHash); clearInterval(timer); };
  }, []);
  useEffect(() => {
    if (signedIn) loadTypes().then(setTypes).catch(() => {});
    if (signedIn) get<Account>('/api/v1/account').then((a) => setName(a.account.name)).catch(() => { setKey(''); setSignedIn(false); });
  }, [signedIn]);

  if (!signedIn) return <SignIn onDone={() => setSignedIn(true)} />;
  const open = (i: Intent) => { setIntent(i); go('playground'); };
  const down = health && !health.ok ? Object.entries(health.checks).filter(([, ok]) => !ok).map(([n]) => n) : [];

  return (
    <AppShell
      sideNav={
        <SideNav
          header={<SideNavHeading heading="Paperlane" subheading={name} icon={<Icon icon={DocumentTextIcon} size="lg" />} headingHref="#statements" />}
          footer={
            <VStack gap={2}>
              <HStack gap={2} vAlign="center">
                <StatusDot variant={health?.ok ? 'success' : 'error'} label={health?.ok ? 'All systems ready' : 'Service problem'} />
                <Text type="supporting">{health ? (health.ok ? health.model : 'Service problem') : 'Offline'}</Text>
              </HStack>
              <HStack gap={1}>
                <Button label={mode === 'dark' ? 'Light theme' : 'Dark theme'} isIconOnly variant="ghost" size="sm"
                  icon={mode === 'dark' ? <Icon icon={SunIcon} size="sm" /> : <Icon icon={MoonIcon} size="sm" />} onClick={onToggle} />
                <Button label="Sign out" variant="ghost" size="sm" icon={<Icon icon={ArrowRightStartOnRectangleIcon} size="sm" />}
                  onClick={() => { setKey(''); setSignedIn(false); }} />
              </HStack>
            </VStack>
          }
        >
          {nav.map((section) => (
            <SideNavSection key={section.title} title={section.title}>
              {section.items.map(([id, label, icon]) => (
                <SideNavItem key={id} label={label} icon={icon} href={`#${id}`} isSelected={page === id} />
              ))}
              {section.title === 'Work' && types.map((t) => (
                <SideNavItem key={t.key} label={`${t.name}s`} icon={typeIcons[t.key] ?? DocumentTextIcon} href={`#doc/${t.key}`} isSelected={page === 'doc' && record === t.key} />
              ))}
            </SideNavSection>
          ))}
        </SideNav>
      }
    >
      <VStack height="100%">
        {down.length > 0 && <Banner status="warning" container="section" title={`Not available right now: ${down.join(', ')}`} />}
        {page === 'statements' && (record ? <Review key={record} id={record} /> : <Statements />)}
        {page === 'doc' && record && (doc ? <RecordReview key={doc} id={doc} /> : <Records key={record} type={record} />)}
        {page === 'kb' && (record && doc ? <Chunks key={`${doc}/${part ?? ''}`} kb={record} doc={doc} initial={part === undefined ? undefined : Number(part)} /> : <KnowledgeBases id={record} onOpen={open} />)}
        {page === 'usage' && <Overview onOpen={open} />}
        {/* Stays mounted so a running job survives a visit to another page. */}
        <Playground intent={intent} active={page === 'playground'} />
        {page === 'documents' && <Documents onOpen={open} />}
        {page === 'schemas' && <Schemas onUse={(schema) => open({ type: 'schema', schema })} />}
        {page === 'keys' && <Keys />}
        {page === 'docs' && <Docs />}
        {page === 'customers' && <Customers />}
      </VStack>
    </AppShell>
  );
}
