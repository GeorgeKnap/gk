import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { type BaseEvent, EventType } from '@ag-ui/core';
import { RunAgentInputSchema } from '@ag-ui/core/schemas';
import { EventEncoder } from '@ag-ui/encoder';
import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createOpenAiLlm } from './agent/openai-llm';
import {
  MAX_TICKET_LENGTH,
  runTriageAgent,
  ticketText,
  type TriageLlm,
} from './agent/triage-agent';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

// Secrets live in a git-ignored .env (see apps/ag-ui-demo/.env.example); real env vars take precedence.
for (const file of ['apps/ag-ui-demo/.env', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

let llm: TriageLlm | undefined;

function getLlm(): TriageLlm {
  return (llm ??= createOpenAiLlm());
}

const RUN_TIMEOUT_MS = 60_000;
const RATE_LIMIT = { runs: 10, windowMs: 60_000 };
const runsByIp = new Map<string, number[]>();

/** In-memory sliding-window limiter; fine for a single-instance demo. */
function allowRun(ip: string): boolean {
  const now = Date.now();
  const recent = (runsByIp.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT.windowMs);
  const allowed = recent.length < RATE_LIMIT.runs;
  if (allowed) recent.push(now);
  runsByIp.set(ip, recent);
  return allowed;
}

/**
 * AG-UI endpoint: accepts a RunAgentInput and streams AG-UI events back as SSE.
 */
app.post('/api/agent', express.json({ limit: '100kb' }), async (req, res) => {
  const parsed = RunAgentInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid RunAgentInput', issues: parsed.error.issues });
    return;
  }
  if (ticketText(parsed.data).length > MAX_TICKET_LENGTH) {
    res.status(400).json({ error: `Tickets are limited to ${MAX_TICKET_LENGTH} characters.` });
    return;
  }
  let model: TriageLlm;
  try {
    model = getLlm();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'LLM configuration is invalid.';
    res.status(503).json({ error: message });
    return;
  }
  if (!allowRun(req.ip ?? 'unknown')) {
    res.status(429).set('Retry-After', '60').json({ error: 'Too many runs, try again in a minute.' });
    return;
  }

  const encoder = new EventEncoder({ accept: req.get('accept') });
  res.status(200).set({
    'Content-Type': encoder.getContentType(),
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders();

  // A client disconnect (e.g. the UI's Cancel button) or the timeout stops the agent and its model calls.
  const disconnect = new AbortController();
  res.on('close', () => disconnect.abort());
  const timeout = AbortSignal.timeout(RUN_TIMEOUT_MS);
  const signal = AbortSignal.any([disconnect.signal, timeout]);

  try {
    for await (const event of runTriageAgent(parsed.data, { llm: model, signal })) {
      if (signal.aborted) break;
      res.write(encoder.encode(event));
    }
    if (timeout.aborted && !disconnect.signal.aborted) {
      res.write(encoder.encode({ type: EventType.RUN_ERROR, message: 'The agent timed out.' } as BaseEvent));
    }
  } catch (error) {
    if (!disconnect.signal.aborted) {
      const message = error instanceof Error ? error.message : 'Agent failed';
      res.write(encoder.encode({ type: EventType.RUN_ERROR, message } as BaseEvent));
    }
  }
  res.end();
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use('/**', (req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  const server = app.listen(port, async (error?: Error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
    // Set when Nx waits for this server to be ready
    if (process.env['NX_READY_SIGNAL_SOCKET']) {
      try {
        // Function keeps TypeScript and bundlers from rewriting or bundling the import
        const load = new Function('s', 'return import(s)') as (
          s: string,
        ) => Promise<{ emitReadySignal(server: unknown): boolean }>;
        (await load('@nx/js/ready-signal')).emitReadySignal(server);
      } catch {
        // @nx/js isn't installed
      }
    }
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
