import type { RequestHandler } from 'express';
import type { ChatCompletionMessageParam } from 'openai/resources';
import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod'; //
import type { z } from 'zod';
import Pokedex from 'pokedex-promise-v2';
import { FinalResponse, Intent, type PromptBodySchema } from '#schemas';

type IncomingPrompt = z.infer<typeof PromptBodySchema>;
type FinalResponseDTO = z.infer<typeof FinalResponse> | { completion: string };

export const createCompletion: RequestHandler<unknown, FinalResponseDTO, IncomingPrompt> = async (
  req,
  res
) => {
  const { prompt, stream } = req.body;
  // define the client connection and use the api key and the url
  const client = new OpenAI({
    apiKey:
      process.env.NODE_ENV === 'development'
        ? process.env.LOCAL_OLLAMA_KEY
        : process.env.GEMINI_API_KEY,
    baseURL:
      process.env.NODE_ENV === 'development'
        ? process.env.LOCAL_OLLAMA_URL
        : process.env.GEMINI_AI_BASE_URL
  });
  // define the model to be used for the llm
  const model =
    process.env.NODE_ENV === 'development'
      ? process.env.LOCAL_OLLAMA_MODEL!
      : process.env.GEMINI_AI_MODEL!;

  // define the message chain / context
  // each message in the chain is an object with 2 properties, role and content
  // we add the ChatCompletionMessageParam type here and we hint that this is
  // going to be an array of messages
  const messages: ChatCompletionMessageParam[] = [
    {
      role: 'system',
      // giving the context to the system so it narrows down how to handle this request
      content:
        'You need to determine if the prompt has anything to do with a Pokémon. You can only answer questions about a SINGLE Pokémon, NOT MULTIPLE of them. In case there are multiple Pokemon mentioned, do not reply. Also avoid any open-ended questions. Reply only if the Pokemon name is literal to an existing Pokemon or try to infer the name the user refers to. But do not reply if the mentioned name is not close to anything from the Pokemon collection.'
    },
    // the second message in the chain is the user prompt
    {
      role: 'user',
      content: prompt
    }
  ];

  // # 1. Intent detection: check if the user prompt passes the instructions given to the system
  // here is where we call AI for the first time and this will
  // contain the whole response returned by AI
  const checkIntentCompletion = await client.chat.completions.parse({
    model,
    messages,
    temperature: 0, // makes the model less creative and straightforward
    response_format: zodResponseFormat(Intent, 'Intent') // defining the expected response format
  });

  // here we are extracting the response returned in our defined schema format
  // and we are accessing the content of the parsed message property, directly
  const intent = checkIntentCompletion.choices[0]?.message.parsed;
  // console.log('Intent completion', intent);

  // console logging the full intent completion response to capture
  // the model (e.g. that I am seeing the gemini model set in the env file)
  // console.log(checkIntentCompletion);

  // check if AI managed to find a pokemon name in the user prompt and if the
  // value for isPokemon was set to true
  if (!intent?.isPokemon) {
    res.status(400).json({
      completion: intent?.aiReason || 'I cannot answer this question. Try asking about a Pokemon.'
    });
    return;
  }

  console.log(`\x1b[35mIntention passed, the prompt refers to ${intent.pokemonName}\x1b[0m`);
  // if the intention passed, then we push the response we got from AI further to the context
  messages.push({
    role: 'assistant',
    // we pass down the stringified AI response object
    // by passing on the intent object, null as a replacement, and 2 as a indentation space
    content: JSON.stringify(intent, null, 2)
  });
  // console.log('Messages array at this point', messages);
  // At this point the messages have 3 objects:
  // - one for the system containing the instructions
  // - second one from the user, containing the user prompt
  // - third one from the assistant, containing the stringified response from the AI
  // with the intent and the extra info with the pokemon name

  // # 2. Fetch the data from an external API
  const P = new Pokedex({
    timeout: 60000 // can set a custom timeout; by default this is set to 10s
  });
  const pokemonData = await P.getPokemonByName(intent.pokemonName.toLowerCase());

  if (!pokemonData) {
    res.status(400).json({
      completion: `Pokemon ${intent.pokemonName} not found.`
    });
    return;
  }
  console.log(`\x1b[35mFetch data for Pokemon: ${intent.pokemonName}\x1b[0m`);

  // # 3. Add the Pokemon data to the messages and generate a final response
  messages.push({
    role: 'assistant',
    content: `This is all the relevant data about the Pokemon: ${
      intent.pokemonName
    }: ${JSON.stringify(pokemonData, null, 2)}
      Combine it with what you know about it to give the user a complete answer.`
  });

  // console.log('Messages array at this point', messages);
  // At this point the messages have 4 objects:
  // - one for the system containing the instructions
  // - second one from the user, containing the user prompt
  // - third one from the assistant, containing the stringified response
  // from AI, with the intent and the extra info for the given pokemon
  // - fourth one is the pokemon data as returned from the external API

  console.log(`\x1b[35mAdded Pokémon data to messages for further processing.\x1b[0m`);

  const finalCompletion = await client.chat.completions.parse({
    model,
    messages,
    temperature: 0,
    response_format: zodResponseFormat(FinalResponse, 'FinalResponses')
  });
  // console logging to get the response including the model
  // console.log(finalCompletion);

  const finalResponse = finalCompletion.choices[0]?.message.parsed;

  if (!finalResponse) {
    res.status(500).json({
      completion: 'Failed to generate a final response.'
    });
    return;
  }
  // logging to the console the parsed response
  // console.log(finalResponse);

  res.json(finalResponse);
};
