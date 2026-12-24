import { z } from 'zod';
import type { PluginAnswer } from '@/plugins/plugin-answers';
import { answerFromHost, type PluginHost } from '@/plugins/plugin-host';

/**
 * What the tab's page does with a message from its plugin's port (ADR 0031, 0035): the requests about
 * notes go to the server, which holds the folder and the API version; the navigations are Kasten's own,
 * so the frame never has to leave its page.
 */

const messageSchema = z.looseObject({ id: z.number().int(), type: z.string() });

export interface BridgeReply extends PluginAnswer {
  id: number;
}

/** Null for a message that is no request: nothing waits for its answer. */
export async function answerFrameMessage(message: unknown, host: PluginHost): Promise<BridgeReply | null> {
  const parsed = messageSchema.safeParse(message);
  if (!parsed.success) return null;
  const { id, ...request } = parsed.data;
  return { id, ...(await answerFromHost(request, host)) };
}
