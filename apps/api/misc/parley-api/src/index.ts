import { Router, type IRequest } from 'itty-router';
import { getContext } from './context';
import { listAttempts, listItems } from './items';
import { synthesize, transcribe } from './sarvam';
import { SCENARIOS } from './scenarios';
import { getSession, NotFound, startSession, takeTurn } from './sessions';
import type { Env } from './types';

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

const router = Router();

router.options(
  '*',
  () =>
    new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    })
);

/** GET /scenarios: conversation scenarios the app can start */
router.get('/scenarios', () =>
  Response.json(SCENARIOS.map(({ id, title, emoji }) => ({ id, title, emoji })))
);

/** POST /transcribe (multipart, field "file"): Kannada speech to verbatim text */
router.post('/transcribe', async (request: IRequest, env: Env) => {
  await getContext(request, env);
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return Response.json(
      { error: 'Expected an audio file in field "file"' },
      { status: 400 }
    );
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: 'Audio too long' }, { status: 413 });
  }
  return Response.json(
    await transcribe(env.SARVAM_API_KEY, file, file.name || 'speech.m4a')
  );
});

/** POST /tts { text }: Kannada text to base64 MP3 (e.g. to hear a corrected sentence) */
router.post('/tts', async (request: IRequest, env: Env) => {
  await getContext(request, env);
  const { text, pace } = (await request.json()) as {
    text?: string;
    pace?: number;
  };
  if (!text?.trim())
    return Response.json({ error: 'text is required' }, { status: 400 });
  return Response.json({
    audio: await synthesize(env.SARVAM_API_KEY, text, pace ?? 1.0),
  });
});

/** POST /sessions { scenario }: start a conversation; returns the tutor's opener */
router.post('/sessions', async (request: IRequest, env: Env) => {
  const { userId, db } = await getContext(request, env);
  const { scenario } = (await request.json()) as { scenario?: string };
  return Response.json(
    await startSession(env, db, userId, scenario ?? 'free'),
    { status: 201 }
  );
});

/** GET /sessions/:id: session with all turns */
router.get('/sessions/:id', async (request: IRequest, env: Env) => {
  const { userId, db } = await getContext(request, env);
  return Response.json(await getSession(db, userId, request.params.id));
});

/** POST /sessions/:id/turns { text, raw_transcript? }: grade what the learner said and reply */
router.post('/sessions/:id/turns', async (request: IRequest, env: Env) => {
  const { userId, db } = await getContext(request, env);
  const { text, raw_transcript } = (await request.json()) as {
    text?: string;
    raw_transcript?: string | null;
  };
  if (!text?.trim())
    return Response.json({ error: 'text is required' }, { status: 400 });
  return Response.json(
    await takeTurn(
      env,
      db,
      userId,
      request.params.id,
      text.trim(),
      raw_transcript ?? null
    )
  );
});

/** GET /items: vocab and grammar items, the ones you struggle with most first */
router.get('/items', async (request: IRequest, env: Env) => {
  const { userId, db } = await getContext(request, env);
  return Response.json(await listItems(db, userId));
});

/** GET /items/:id/attempts: recent right/wrong uses of one item */
router.get('/items/:id/attempts', async (request: IRequest, env: Env) => {
  const { userId, db } = await getContext(request, env);
  return Response.json(await listAttempts(db, userId, request.params.id));
});

router.all('*', () => new Response('Not found', { status: 404 }));

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext
  ): Promise<Response> {
    let response: Response;
    try {
      response = await router.handle(request, env, ctx);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Internal server error';
      const status =
        err instanceof NotFound
          ? 404
          : message.includes('Authorization') || message.includes('token')
            ? 401
            : 500;
      if (status === 500) console.error(err);
      response = Response.json({ error: message }, { status });
    }
    const withCors = new Response(response.body, response);
    withCors.headers.set('Access-Control-Allow-Origin', '*');
    return withCors;
  },
} satisfies ExportedHandler<Env>;
