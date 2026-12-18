import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { RendererToAgentMessageSchema } from '@a2ui/web_core/v1_0';
import { z } from 'zod';
import type { AgentToRendererMessage, RendererToAgentMessage } from '@a2ui/agent';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CafeAgentService } from './server/cafe-agent-service';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();
const cafeAgent = new CafeAgentService();

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/**', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

const agentRequestSchema = z
  .object({
    sessionId: z.string().min(1).max(100),
    prompt: z.string().trim().min(1).max(500).optional(),
    message: z.record(z.unknown()).optional(),
  })
  .refine((body) => (body.prompt === undefined) !== (body.message === undefined), {
    message: 'Provide either a prompt or a renderer message.',
  });

app.use(express.json({ limit: '16kb' }));

app.get('/api/agent/status', (_req, res) => {
  res.json({
    configured: Boolean(process.env['OPENAI_API_KEY']),
    model: process.env['OPENAI_MODEL'] ?? 'gpt-4.1-mini',
  });
});

app.post('/api/agent', async (req, res) => {
  const parsed = agentRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: 'Provide a session ID and exactly one prompt or renderer message.' });
    return;
  }

  if (!process.env['OPENAI_API_KEY']) {
    res.status(503).json({
      error:
        'OPENAI_API_KEY is not configured. Add it to the server environment and restart the app.',
    });
    return;
  }

  const body = parsed.data;
  let rendererMessage: RendererToAgentMessage | undefined;
  if (body.message !== undefined) {
    const parsedMessage = RendererToAgentMessageSchema.safeParse(body.message);
    if (!parsedMessage.success) {
      res.status(400).json({ error: 'The renderer message is not a valid A2UI v1.0 message.' });
      return;
    }
    rendererMessage = parsedMessage.data;
  }

  const controller = new AbortController();
  res.on('close', () => controller.abort());
  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();

  try {
    let events: AsyncGenerator<AgentToRendererMessage>;
    if (rendererMessage !== undefined) {
      events = cafeAgent.handleRendererMessage(body.sessionId, rendererMessage, controller.signal);
    } else if (body.prompt !== undefined) {
      events = cafeAgent.runTurn(body.sessionId, body.prompt, controller.signal);
    } else {
      throw new Error('The validated request did not contain a prompt or renderer message.');
    }

    for await (const message of events) {
      if (controller.signal.aborted || res.destroyed) {
        break;
      }
      res.write(`event: message\ndata: ${JSON.stringify(message)}\n\n`);
    }
  } catch (error) {
    console.error('A2UI agent request failed:', error);
    if (!controller.signal.aborted && !res.destroyed) {
      res.write(
        `event: error\ndata: ${JSON.stringify({ error: 'The agent could not complete this request. Check the server logs.' })}\n\n`,
      );
    }
  } finally {
    if (!res.destroyed) {
      res.end();
    }
  }
});

app.use(
  '/api',
  (error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('Invalid A2UI API request:', error);
    if (!res.headersSent) {
      res.status(400).json({ error: 'Invalid API request body.' });
    } else {
      next(error);
    }
  },
);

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
