import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { reader, reviewer, writer } from './prompts.js';
import { factsSchema, replySchema, reviewSchema } from './schemas.js';

export class AiError extends Error {}

function explain(error) {
  if (error instanceof Anthropic.AuthenticationError) return 'the API key was refused';
  if (error instanceof Anthropic.RateLimitError) return 'too many requests, try again later';
  if (error instanceof Anthropic.APIConnectionError) return 'no connection to the AI service';
  if (error instanceof Anthropic.APIError) return `the AI service answered with an error (${error.status ?? 'unknown'})`;
  return 'no usable answer, check the API key and the model name';
}

export function createLiveAi({ company, model, client = new Anthropic() }) {
  async function ask({ system, input, schema, effort }) {
    let answer;
    try {
      answer = await client.beta.messages.parse({
        model,
        max_tokens: 16000,
        system,
        messages: [{ role: 'user', content: input }],
        output_config: { effort, format: betaZodOutputFormat(schema) },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      }, { timeout: 60_000 });
    } catch (error) {
      throw new AiError(explain(error), { cause: error });
    }
    if (answer.stop_reason !== 'end_turn' || !answer.parsed_output) {
      throw new AiError(`the AI stopped early (${answer.stop_reason})`);
    }
    return answer.parsed_output;
  }

  return {
    mode: 'live',

    async check() {
      try {
        await client.models.retrieve(model);
        return '';
      } catch (error) {
        return explain(error);
      }
    },

    read: (task) => ask({
      system: reader.system(company), input: reader.input(task), schema: factsSchema(company), effort: 'low',
    }),
    write: (task) => ask({
      system: writer.system(company), input: writer.input(task), schema: replySchema, effort: 'medium',
    }),
    review: (task) => ask({
      system: reviewer.system(company), input: reviewer.input(task), schema: reviewSchema, effort: 'medium',
    }),
  };
}
