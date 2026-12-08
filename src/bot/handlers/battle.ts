import type { Context } from 'grammy';
import type { AppDependencies } from '../../app/dependencies.js';
import { answerCallback, ensureUserFromContext, playerFacingError } from '../helpers.js';

export async function handleBattleStart(
  ctx: Context,
  matchId: number,
  deps: AppDependencies,
): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  try {
    await deps.battle.startBattle(matchId, user.telegram_id);
    await answerCallback(ctx, '⚔️ Battle started.');
  } catch (error) {
    deps.logger.info({ err: error, matchId, userId: user.telegram_id }, 'battle start rejected');
    await answerCallback(ctx, playerFacingError(error), true);
  }
}
