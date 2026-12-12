import { handle } from '../../../../server/attribution.mjs';

export const runtime = 'nodejs';
export const maxDuration = 40;

export function POST(request: Request) {
  return handle(request);
}
