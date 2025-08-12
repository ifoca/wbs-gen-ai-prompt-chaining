import type { RequestHandler } from 'express';
import type { ChatCompletionCreateParamsNonStreaming } from 'openai/resources';
import type { z } from 'zod';
import { createOpenAICompletion } from '#utils';
import type { promptBodySchema } from '#schemas';
import OpenAI from 'openai';

type IncomingPrompt = z.infer<typeof promptBodySchema>;
type ResponseCompletion = { completion: string };

export const createCompletion: RequestHandler<unknown, ResponseCompletion, IncomingPrompt> = async (
  req,
  res
) => {
  const { prompt, stream } = req.body;
  const client = new OpenAI({
    apiKey:
      process.env.NODE_ENV === 'development'
        ? process.env.LOCAL_LLM_KEY
        : process.env.OPENAI_API_KEY,
    baseURL: process.env.NODE_ENV === 'development' ? process.env.LOCAL_LLM_URL : undefined
  });
  const baseRequest: ChatCompletionCreateParamsNonStreaming = {
    model:
      process.env.NODE_ENV === 'development'
        ? process.env.LOCAL_LLM_MODEL!
        : process.env.OPENAI_MODEL!,
    messages: [
      { role: 'developer', content: 'You are a helpful assisstant' },
      { role: 'user', content: prompt }
    ]
  };
  await createOpenAICompletion(client, res, baseRequest, stream);
};
