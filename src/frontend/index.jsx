import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  Link,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const ConflictCard = ({ item }) => (
  <SectionMessage
    title={item.level === 'conflict' ? 'Potential architectural conflict' : 'Related decision'}
    appearance={item.level === 'conflict' ? 'warning' : 'information'}
  >
    <Stack space="space.100">
      <Text>
        <Strong>Decision: </Strong>
        {item.title}
      </Text>
      <Text>
        <Strong>Rule: </Strong>
        {item.rule}
      </Text>
      {item.owner ? (
        <Text>
          <Strong>Owner: </Strong>
          {item.owner}
        </Text>
      ) : null}
      <Text>
        <Strong>Applies to: </Strong>
        {item.scope}
      </Text>
      <Text>
        <Strong>Matched on: </Strong>
        {item.matchedTerms.join(', ')}
      </Text>
      {item.sourceUrl ? (
        <Text>
          <Strong>Source: </Strong>
          <Link href={item.sourceUrl} openNewTab>
            Open the decision record
          </Link>
        </Text>
      ) : (
        <Text>
          <Strong>Source: </Strong>
          {item.id}
        </Text>
      )}
      <Text>Review the proposed implementation before proceeding.</Text>
    </Stack>
  </SectionMessage>
);

const App = () => {
  const [state, setState] = useState({ loading: true });

  const check = useCallback(() => {
    setState({ loading: true });
    invoke('checkIssue')
      .then((result) => setState({ loading: false, result }))
      .catch(() => setState({ loading: false, result: { error: 'The check failed. Try again.' } }));
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  if (state.loading) {
    return <Spinner label="Checking this issue against recorded decisions" />;
  }

  const { result } = state;
  if (result.error) {
    return (
      <Stack space="space.100">
        <Text>{result.error}</Text>
        <Button onClick={check}>Check again</Button>
      </Stack>
    );
  }

  const conflicts = result.conflicts || [];
  const uniqueConflicts = [];
  for (const item of conflicts) {
    const norm = (item.rule || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const tokens = (item.rule || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2);
    const tokenSet = new Set(tokens);

    const isDup = uniqueConflicts.some((existing) => {
      if (existing.id === item.id) return true;
      const exNorm = (existing.rule || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (norm && exNorm === norm) return true;
      const exTokens = (existing.rule || '')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 2);
      const overlap = exTokens.filter((t) => tokenSet.has(t)).length;
      return overlap >= 3;
    });

    if (!isDup) {
      uniqueConflicts.push(item);
    }
  }

  return (
    <Stack space="space.150">
      {uniqueConflicts.length === 0 ? (
        <Text>No related architectural decisions found for this issue.</Text>
      ) : (
        uniqueConflicts.map((item) => <ConflictCard key={item.id} item={item} />)
      )}
      <Button onClick={check}>Check again</Button>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
