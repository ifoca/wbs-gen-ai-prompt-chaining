import type { Response } from 'express';
import type { ChatCompletionCreateParamsNonStreaming } from 'openai/resources';
import OpenAI from 'openai';

// create generic function which takes multiple parameters:
// the client connection / url
// the response
// the request
// and the stream
export const createOpenAICompletion = async (
  client: OpenAI,
  res: Response,
  ollamaRequest: ChatCompletionCreateParamsNonStreaming,
  stream: boolean
) => {
  // check if the stream is provided, `stream: true`
  if (stream) {
    // if stream is provided, we add the property to the request with a spread operator
    const completion = await client.chat.completions.create({
      ...ollamaRequest,
      stream
    });
    // and we set the headers needed for streaming, to keep the connection alive
    // after each chunk of data is received and to get the data returned with a
    // text/event-stream type instead of application/json
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // loops through each chunk of data and return the content from them,
    // and return them (write) in the response with the format `data: ...`
    for await (const part of completion) {
      if (part.choices[0]?.delta?.content) {
        res.write(`data: ${part.choices[0].delta.content}\n\n`);
      }
    }
    // closes the connection once every chunk is returned
    res.end();
    return;
    // if the stream property is not provided, we get the data in a single response
    // and return it with a status of 200 and write inside an object the content as
    // a value assigned to the completion property
    // if the response does not return content, we fallback to a default message
  } else {
    const completion = await client.chat.completions.create(ollamaRequest);
    res
      .status(200)
      .json({ completion: completion.choices[0]?.message.content || 'No completion generated' });
  }
};
