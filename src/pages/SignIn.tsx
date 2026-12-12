import { DocumentTextIcon } from '@heroicons/react/24/outline';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Center } from '@astryxdesign/core/Center';
import { Heading } from '@astryxdesign/core/Heading';
import { Icon } from '@astryxdesign/core/Icon';
import { VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useState } from 'react';
import { get, setKey } from '../api';

// Follows the Astryx login-card template.
export function SignIn({ onDone }: { onDone: () => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const submit = async () => {
    setKey(value.trim());
    try {
      await get('/api/v1/account');
      onDone();
    } catch (e) {
      setKey('');
      setError((e as Error).message);
    }
  };
  return (
    <Center axis="both" padding={6} height="100dvh">
      <VStack gap={4} hAlign="center" width={400}>
        <VStack gap={2} hAlign="center">
          <Icon icon={DocumentTextIcon} size="lg" />
          <Text type="large">Paperlane</Text>
        </VStack>
        <Card padding={8} width="100%">
          <VStack gap={4} hAlign="stretch">
            <VStack gap={1} hAlign="center">
              <Heading level={2} accessibilityLevel={1}>Sign in</Heading>
              <Text type="supporting" color="secondary">Use the API key for your account.</Text>
            </VStack>
            <TextInput label="API key" type="password" value={value} onChange={setValue} onEnter={submit} placeholder="pl_…"
              status={error ? { type: 'error', message: error } : undefined} />
            <Button label="Sign in" variant="primary" isDisabled={!value.trim()} clickAction={submit} />
          </VStack>
        </Card>
        <Text type="supporting" color="secondary">No key yet? Ask your administrator.</Text>
      </VStack>
    </Center>
  );
}
