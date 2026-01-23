import { Router } from 'express';
import { createCompletion } from '#controllers';
import { validateBodyZod } from '#middlewares';
import { PromptBodySchema } from '#schemas';

const completionsRouter = Router();
// validates the schema
// then move to the next function, to create the completion
completionsRouter.post('/chained-prompt', validateBodyZod(PromptBodySchema), createCompletion);

export default completionsRouter;
