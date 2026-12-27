import { z } from 'zod';
import type { PluginAnswer } from '@/plugins/plugin-answers';
import { answerFromHost, type PluginHost } from '@/plugins/plugin-host';

const messageSchema = z.looseObject({ id: z.number().int(), type: z.string() });

export interface BridgeReply extends PluginAnswer {
  id: number;
}

export async function answerFrameMessage(message: unknown, host: PluginHost): Promise<BridgeReply | null> {
  const parsed = messageSchema.safeParse(message);
  if (!parsed.success) return null;
  const { id, ...request } = parsed.data;
  return { id, ...(await answerFromHost(request, host)) };
}
