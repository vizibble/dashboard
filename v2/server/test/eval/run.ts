/**
 * Asks the configured model every question over the made-up plant, through the same short tool list
 * Claude and ChatGPT get. Costs model tokens, so it is run by hand:
 *
 *   bun test/eval/run.ts            all questions
 *   bun test/eval/run.ts "energy"   only those containing the word
 *
 * Nothing is read from or written to a real organisation.
 */
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { Agent, run, setTracingDisabled, tool } from '@openai/agents';
import { setSystemTime } from 'bun:test';

import { modules } from '@/mcp/modules';
import { createServerFactory } from '@/mcp/server/server';

import { NOW, plant } from './plant';
import { questions, type Question } from './questions';

const model = process.env.AI_MODEL;

if (!model || !process.env.OPENAI_API_KEY) {
  throw new Error('Set AI_MODEL and OPENAI_API_KEY.');
}
setTracingDisabled(true);

const tools = modules.flatMap((module) => module.tools);

async function ask(question: Question) {
  const { api, changes } = plant();

  const server = createServerFactory({ tools, client: api })({
    authInfo: {
      token: 't',
      clientId: 'eval',
      scopes: ['vizibble:read', 'vizibble:write'],
      extra: { userId: 'u' },
    },
  } as never);

  const [a, b] = InMemoryTransport.createLinkedPair();

  const client = new Client({ name: 'eval', version: '1' });

  await Promise.all([server.connect(a), client.connect(b)]);

  const used: string[] = [];

  const agent = new Agent({
    name: 'eval',
    model,
    instructions: `${client.getInstructions() ?? ''}\nNow: ${NOW.toISOString()}. Answer briefly.`,
    tools: (await client.listTools()).tools.map((t) =>
      tool({
        name: t.name,
        description: t.description ?? t.name,
        parameters: { ...(t.inputSchema as object), additionalProperties: true } as never,
        strict: false,
        async execute(input: unknown) {
          const args = input as Record<string, unknown>;

          used.push(typeof args.tool === 'string' ? args.tool : t.name);
          // The clock is moved only while a tool runs, so requests to the model keep the real time.
          setSystemTime(NOW);
          try {
            const result = await client.callTool({ name: t.name, arguments: args });

            return (result.content as { text: string }[])[0]?.text ?? '';
          } finally {
            setSystemTime();
          }
        },
      }),
    ),
  });

  const result = await run(agent, question.ask, { maxTurns: 14, signal: AbortSignal.timeout(90_000) });

  const answer = String(result.finalOutput ?? '');

  const problems = (question.says ?? []).filter((p) => !p.test(answer)).map((p) => `answer lacks ${p}`);

  if (question.never?.test(answer)) {
    problems.push(`answer has ${question.never}`);
  }
  const [operation, contains] = question.change ?? [];

  const made = changes.map((c) => c.operation).join(', ');

  if (made !== (operation ?? '')) {
    problems.push(`changes: ${made || 'none'}; expected ${operation ?? 'none'}`);
  } else if (contains && !JSON.stringify(changes[0]?.args).includes(contains)) {
    problems.push(`change lacks "${contains}"`);
  }

  return {
    problems,
    answer,
    used,
    tokens: result.runContext.usage.inputTokens + result.runContext.usage.outputTokens,
  };
}

const wanted = questions.filter((q) => q.ask.toLowerCase().includes((process.argv[2] ?? '').toLowerCase()));

let passed = 0;

let tokens = 0;

// One at a time: the made-up clock is shared.
for (const question of wanted) {
  try {
    const result = await ask(question);

    passed += result.problems.length === 0 ? 1 : 0;
    tokens += result.tokens;
    console.log(
      `${result.problems.length === 0 ? 'PASS' : 'FAIL'}  ${result.tokens} tokens  ${question.ask}`,
    );
    console.log(`      ${result.used.join(' → ')}`);
    if (result.problems.length > 0) {
      console.log(`      ${result.problems.join('; ')}\n      ${result.answer.slice(0, 300)}`);
    }
  } catch (error) {
    console.log(`FAIL  ${question.ask}\n      ${(error as Error).message}`);
  }
}
console.log(
  `\n${passed}/${wanted.length} passed, ${Math.round(tokens / Math.max(1, wanted.length))} tokens a question`,
);
process.exit(passed === wanted.length ? 0 : 1);
