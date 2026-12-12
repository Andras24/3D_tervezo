// camelRun (Claude Managed Agents) ügynök – szerveroldali ellenőrző szkript.
// Használat: CAMELRUN_API_KEY=cr_live_… npm run camelrun
// A kulcs csak a környezetben (szerveren) él, a böngészőbe nem kerül.
import { existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';

// A camelRun kompatibilitási végpont. A /v1 utótagot az SDK teszi hozzá.
const BASE_URL = 'https://run.camelai.com/anthropic';
// A munkamenet a camelRun oldalán marad meg, nem a böngészőben.
const MODEL = process.env.CAMELRUN_MODEL || 'claude-sonnet-5-5';
const TURN_TIMEOUT_MS = 180_000;

const FIRST_MESSAGE = 'Jegyezd meg ezt a számot: 417. Egy rövid mondatban válaszolj.';
const FOLLOW_UP = 'Melyik számot jegyezted meg? Csak a számot írd le.';

if (existsSync('.env')) process.loadEnvFile('.env');

function note(text) {
  console.log(text);
}

function fail(text) {
  console.error(`HIBA: ${text}`);
  process.exitCode = 1;
}

// Egy kör: üzenet a munkamenetbe, majd a stream végéig várunk.
// Elfogadott vég: jön `agent.message`, és a munkamenet hiba nélkül `idle` lesz (`end_turn`).
async function runTurn(client, sessionId, text) {
  const stream = await client.beta.sessions.events.stream(sessionId, {}, {
    signal: AbortSignal.timeout(TURN_TIMEOUT_MS),
  });

  const blocks = [];
  let stopReason = null;
  let error = null;

  try {
    await client.beta.sessions.events.send(sessionId, {
      events: [{ type: 'user.message', content: [{ type: 'text', text }] }],
    });

    for await (const event of stream) {
      if (event.type === 'agent.message') {
        blocks.push(
          event.content
            .filter((block) => block.type === 'text')
            .map((block) => block.text)
            .join(''),
        );
      } else if (event.type === 'session.error') {
        error = event.error;
      } else if (event.type === 'session.status_idle') {
        stopReason = event.stop_reason;
        break;
      }
    }
  } finally {
    stream.controller.abort();
  }

  if (error) {
    throw new Error(`a munkamenet hibát jelzett: ${error.type ?? 'ismeretlen'} ${error.message ?? ''}`.trim());
  }
  if (!stopReason) {
    throw new Error('nem érkezett lezáró esemény (session.status_idle) a kör végére');
  }
  if (stopReason.type !== 'end_turn') {
    throw new Error(`a kör nem normál véggel zárt: ${stopReason.type}`);
  }

  const answer = blocks.join('\n').trim();
  if (!answer) {
    throw new Error('nem érkezett ügynökválasz (agent.message)');
  }
  return answer;
}

async function main() {
  if (!process.env.CAMELRUN_API_KEY) {
    note('Nincs CAMELRUN_API_KEY a környezetben.');
    note('Készíts kulcsot a camelRun oldalán, majd indítsd így: CAMELRUN_API_KEY=cr_live_… npm run camelrun');
    process.exitCode = 2;
    return;
  }

  const client = new Anthropic({
    baseURL: BASE_URL,
    apiKey: process.env.CAMELRUN_API_KEY,
  });

  const environment = await client.beta.environments.create({
    name: 'butortervezo',
    config: { type: 'cloud' },
  });
  note(`környezet: ${environment.id}`);

  const agent = await client.beta.agents.create({
    name: 'Butortervezo mester',
    model: MODEL,
    system:
      'Bútortervező asszisztens vagy. Magyarul, tömören válaszolj. A méreteket milliméterben add meg.',
    tools: [{ type: 'agent_toolset_20260401' }],
  });
  note(`ügynök: ${agent.id} (${MODEL})`);

  const session = await client.beta.sessions.create({
    agent: agent.id,
    environment_id: environment.id,
  });
  note(`munkamenet: ${session.id}`);
  if (session.camelrun_agent_key) note(`camelRun ügynökkulcs: ${session.camelrun_agent_key}`);

  note('\n1. kör:');
  const first = await runTurn(client, session.id, FIRST_MESSAGE);
  note(`  válasz: ${first}`);

  note('\n2. kör (ugyanabban a munkamenetben):');
  const second = await runTurn(client, session.id, FOLLOW_UP);
  note(`  válasz: ${second}`);

  if (second.includes('417')) {
    note('\nOK: a folytatás ugyanabban a munkamenetben futott, az ügynök emlékezett.');
  } else {
    note('\nFIGYELEM: a folytatás lefutott, de a korábbi szám nem jött vissza a válaszban.');
  }
  note(`Kész. Munkamenet: ${session.id}`);
}

main().catch((error) => {
  fail(`${error?.status ?? ''} ${error?.message ?? error}`.trim());
  if (error?.requestID) note(`request-id: ${error.requestID}`);
  process.exitCode = 1;
});
