import type { Database } from '../database/client.js';
import type { BattleReport } from '../game/battle-report.js';
import { ForbiddenError, NotFoundError } from '../shared/errors.js';
import type { BattleService } from './battle-service.js';

export interface HistoryEntry {
  resultId: number;
  matchId: number;
  challengerId: number;
  opponentId: number;
  challengerName: string;
  opponentName: string;
  rawOutcome: 'challenger_win' | 'opponent_win' | 'draw';
  challengerPoints: number;
  opponentPoints: number;
  challengerXp: number;
  opponentXp: number;
  challengerRatingChange: number;
  opponentRatingChange: number;
  finalizedAt: Date;
}

export interface HistoryPage {
  entries: HistoryEntry[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

function nameOf(firstName: string, lastName: string | null): string {
  return [firstName, lastName ?? ''].filter(Boolean).join(' ').trim() || 'Duelist';
}

export class HistoryService {
  constructor(
    private readonly db: Database,
    private readonly battle: BattleService,
  ) {}

  async listPlayerHistory(userId: number, page = 0, pageSize = 8): Promise<HistoryPage> {
    return this.listHistory(userId, page, pageSize);
  }

  async listAdminHistory(page = 0, pageSize = 10): Promise<HistoryPage> {
    return this.listHistory(null, page, pageSize);
  }

  async getPlayerHistoryDetail(resultId: number, userId: number): Promise<BattleReport> {
    const result = await this.requireParticipants(resultId);
    if (result.challengerId !== userId && result.opponentId !== userId) {
      throw new ForbiddenError(
        'You can only inspect your own match history',
        undefined,
        'NOT_PARTICIPANT',
      );
    }
    return this.requireReport(resultId);
  }

  async getAdminHistoryDetail(resultId: number): Promise<BattleReport> {
    return this.requireReport(resultId);
  }

  private async requireParticipants(
    resultId: number,
  ): Promise<{ challengerId: number; opponentId: number }> {
    const row = await this.db
      .selectFrom('battle_results')
      .select(['challenger_id', 'opponent_id'])
      .where('id', '=', resultId)
      .executeTakeFirst();
    if (!row) throw new NotFoundError('Match history entry was not found');
    return { challengerId: row.challenger_id, opponentId: row.opponent_id };
  }

  private async requireReport(resultId: number): Promise<BattleReport> {
    const report = await this.battle.loadReport(resultId);
    if (!report) throw new NotFoundError('Match history entry was not found');
    return report;
  }

  private async listHistory(
    userId: number | null,
    page: number,
    pageSize: number,
  ): Promise<HistoryPage> {
    const safeSize = Math.min(20, Math.max(1, pageSize));
    let countQuery = this.db
      .selectFrom('battle_results')
      .select((eb) => eb.fn.countAll<number>().as('count'));
    if (userId !== null) {
      countQuery = countQuery.where((eb) =>
        eb.or([eb('challenger_id', '=', userId), eb('opponent_id', '=', userId)]),
      );
    }
    const totalRow = await countQuery.executeTakeFirst();
    const total = Number(totalRow?.count ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / safeSize));
    const safePage = Math.min(Math.max(0, page), totalPages - 1);

    let query = this.db
      .selectFrom('battle_results as br')
      .innerJoin('users as c', 'c.telegram_id', 'br.challenger_id')
      .innerJoin('users as o', 'o.telegram_id', 'br.opponent_id')
      .select([
        'br.id',
        'br.match_id',
        'br.challenger_id',
        'br.opponent_id',
        'br.outcome',
        'br.challenger_points',
        'br.opponent_points',
        'br.challenger_xp',
        'br.opponent_xp',
        'br.challenger_rating_change',
        'br.opponent_rating_change',
        'br.finalized_at',
        'c.first_name as challenger_first',
        'c.last_name as challenger_last',
        'o.first_name as opponent_first',
        'o.last_name as opponent_last',
      ])
      .orderBy('br.finalized_at', 'desc')
      .orderBy('br.id', 'desc')
      .limit(safeSize)
      .offset(safePage * safeSize);
    if (userId !== null) {
      query = query.where((eb) =>
        eb.or([eb('br.challenger_id', '=', userId), eb('br.opponent_id', '=', userId)]),
      );
    }
    const rows = await query.execute();

    return {
      entries: rows.map((row) => ({
        resultId: row.id,
        matchId: row.match_id,
        challengerId: row.challenger_id,
        opponentId: row.opponent_id,
        challengerName: nameOf(row.challenger_first, row.challenger_last),
        opponentName: nameOf(row.opponent_first, row.opponent_last),
        rawOutcome: row.outcome as HistoryEntry['rawOutcome'],
        challengerPoints: row.challenger_points,
        opponentPoints: row.opponent_points,
        challengerXp: row.challenger_xp,
        opponentXp: row.opponent_xp,
        challengerRatingChange: row.challenger_rating_change,
        opponentRatingChange: row.opponent_rating_change,
        finalizedAt: row.finalized_at,
      })),
      page: safePage,
      pageSize: safeSize,
      total,
      totalPages,
    };
  }
}
