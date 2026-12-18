import { type BaseEvent, EventType, type RunAgentInput } from '@ag-ui/core';
import { runTriageAgent, type TriageAgentOptions, type TriageLlm } from './triage-agent';

function input(content: string): RunAgentInput {
  return {
    threadId: 't1',
    runId: 'r1',
    state: {},
    messages: [{ id: 'm1', role: 'user', content }],
    tools: [],
    context: [],
    forwardedProps: {},
  };
}

async function collect(content: string, options: TriageAgentOptions) {
  const events: BaseEvent[] = [];
  for await (const event of runTriageAgent(input(content), options)) events.push(event);
  return events;
}

const replyText = (events: BaseEvent[]) =>
  events
    .filter((e) => e.type === EventType.TEXT_MESSAGE_CONTENT)
    .map((e) => (e as unknown as { delta: string }).delta)
    .join('');

function fakeLlm(classification: string, chunks = ['Hello ', 'there.']): TriageLlm {
  return {
    model: 'fake-model',
    classify: async () => classification,
    async *streamReply() {
      yield* chunks;
    },
  };
}

describe('runTriageAgent', () => {
  it('streams lifecycle, steps, state and text events in protocol order', async () => {
    const llm = fakeLlm('{"category":"billing","priority":"high","sentiment":"neutral"}');
    const events = await collect('Invoice is wrong\nI was billed twice.', { llm });
    const types = events.map((e) => e.type);

    expect(types[0]).toBe(EventType.RUN_STARTED);
    expect(events[1]).toMatchObject({
      type: EventType.STATE_SNAPSHOT,
      snapshot: { agent: { model: 'fake-model' } },
    });
    expect(types.at(-1)).toBe(EventType.RUN_FINISHED);
    expect(
      events.filter((e) => e.type === EventType.STEP_STARTED).map((e) => (e as unknown as { stepName: string }).stepName),
    ).toEqual(['analyze', 'route', 'draft-reply']);
    expect(types.indexOf(EventType.TEXT_MESSAGE_START)).toBeLessThan(
      types.indexOf(EventType.TEXT_MESSAGE_END),
    );

    const text = replyText(events);
    expect(text).toBe('Hello there.');
    expect(events.at(-2)).toMatchObject({
      type: EventType.STATE_DELTA,
      delta: [{ op: 'replace', path: '/ticket/status', value: 'triaged' }],
    });
  });

  it('emits RUN_ERROR for an empty ticket', async () => {
    const types = (await collect('   ', { llm: fakeLlm('{}') })).map((e) => e.type);
    expect(types).toEqual([EventType.RUN_STARTED, EventType.RUN_ERROR]);
  });

  it('validates the classification, routes in code and streams the model reply', async () => {
    const llm = fakeLlm('{"category":"outage","priority":"urgent","sentiment":"negative"}');
    const events = await collect('Site is down', { llm });

    expect(events[1]).toMatchObject({ snapshot: { agent: { model: 'fake-model' } } });
    expect(events).toContainEqual(
      expect.objectContaining({
        type: EventType.STATE_DELTA,
        delta: [{ op: 'replace', path: '/ticket/team', value: 'Site Reliability' }],
      }),
    );
    expect(replyText(events)).toBe('Hello there.');
    expect(events.at(-1)?.type).toBe(EventType.RUN_FINISHED);
  });

  it.each([
    ['invalid JSON', 'not json'],
    ['a value outside the schema', '{"category":"outage","priority":"critical","sentiment":"negative"}'],
  ])('emits RUN_ERROR when the model returns %s', async (_, raw) => {
    const events = await collect('Site is down', { llm: fakeLlm(raw) });
    expect(events.at(-1)?.type).toBe(EventType.RUN_ERROR);
    expect(events.some((e) => e.type === EventType.TEXT_MESSAGE_START)).toBe(false);
  });

  it('stops quietly when the run is aborted mid-reply', async () => {
    const abort = new AbortController();
    const llm: TriageLlm = {
      model: 'fake-model',
      classify: async () => '{"category":"general","priority":"normal","sentiment":"neutral"}',
      async *streamReply() {
        yield 'Partial ';
        abort.abort();
        yield 'never sent';
      },
    };
    const events = await collect('Question', { llm, signal: abort.signal });

    expect(replyText(events)).toBe('Partial ');
    expect(events.map((e) => e.type)).not.toContain(EventType.RUN_FINISHED);
    expect(events.map((e) => e.type)).not.toContain(EventType.RUN_ERROR);
  });
});
