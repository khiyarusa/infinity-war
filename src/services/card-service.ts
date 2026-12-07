import type { Database } from '../database/client.js';
import type { CardRow } from '../database/types.js';
import { NotFoundError, ValidationError } from '../shared/errors.js';
import { assertStatValue, normalizeCardName } from '../shared/validation.js';

export interface DuplicateMatch {
  card: CardRow;
  reasons: Array<'name' | 'file'>;
}

export interface CreateCardInput {
  name: string;
  power: number;
  speed: number;
  agility: number;
  imageFileId: string;
  imageFileUniqueId: string;
  archivedChatId: number;
  archivedMessageId: number;
  uploadedBy: number | null;
}

export interface CardPage {
  cards: CardRow[];
  total: number;
  page: number;
  pageSize: number;
}

export class CardService {
  constructor(private readonly db: Database) {}

  async getNextCardId(): Promise<number> {
    const row = await this.db
      .selectFrom('counters')
      .select('next_value')
      .where('name', '=', 'card_id')
      .executeTakeFirst();
    return row?.next_value ?? 1;
  }

  async getById(cardId: number): Promise<CardRow | null> {
    const card = await this.db
      .selectFrom('cards')
      .selectAll()
      .where('id', '=', cardId)
      .executeTakeFirst();
    return card ?? null;
  }

  async requireById(cardId: number): Promise<CardRow> {
    const card = await this.getById(cardId);
    if (!card) {
      throw new NotFoundError(`Card ${cardId} was not found`, 'کارت مورد نظر پیدا نشد.');
    }
    return card;
  }

  async findDuplicates(name: string, fileUniqueId: string): Promise<DuplicateMatch[]> {
    const normalized = normalizeCardName(name);
    const rows = await this.db
      .selectFrom('cards')
      .selectAll()
      .where((eb) =>
        eb.or([
          eb('normalized_name', '=', normalized),
          eb('image_file_unique_id', '=', fileUniqueId),
        ]),
      )
      .orderBy('id', 'asc')
      .limit(5)
      .execute();

    return rows.map((card) => {
      const reasons: Array<'name' | 'file'> = [];
      if (card.normalized_name === normalized) reasons.push('name');
      if (card.image_file_unique_id === fileUniqueId) reasons.push('file');
      return { card, reasons };
    });
  }

  async createCard(executor: Database, input: CreateCardInput): Promise<CardRow> {
    assertStatValue(input.power, 'قدرت');
    assertStatValue(input.speed, 'سرعت');
    assertStatValue(input.agility, 'چابکی');

    const normalized = normalizeCardName(input.name);
    if (!normalized) {
      throw new ValidationError('Card name normalizes to an empty value');
    }

    const counter = await executor
      .selectFrom('counters')
      .select('next_value')
      .where('name', '=', 'card_id')
      .forUpdate()
      .executeTakeFirst();
    if (!counter) {
      throw new Error('card_id counter is missing');
    }
    const cardId = counter.next_value;

    await executor
      .updateTable('counters')
      .set({ next_value: cardId + 1, updated_at: new Date() })
      .where('name', '=', 'card_id')
      .execute();

    await executor
      .insertInto('cards')
      .values({
        id: cardId,
        name: input.name.trim(),
        normalized_name: normalized,
        power: input.power,
        speed: input.speed,
        agility: input.agility,
        image_file_id: input.imageFileId,
        image_file_unique_id: input.imageFileUniqueId,
        archived_chat_id: input.archivedChatId,
        archived_message_id: input.archivedMessageId,
        uploaded_by: input.uploadedBy,
      })
      .execute();

    return executor
      .selectFrom('cards')
      .selectAll()
      .where('id', '=', cardId)
      .executeTakeFirstOrThrow();
  }

  async list(page = 0, pageSize = 5): Promise<CardPage> {
    const safePage = Math.max(0, Math.floor(page));
    const safeSize = Math.min(20, Math.max(1, Math.floor(pageSize)));
    const [rows, totalRow] = await Promise.all([
      this.db
        .selectFrom('cards')
        .selectAll()
        .orderBy('id', 'asc')
        .limit(safeSize)
        .offset(safePage * safeSize)
        .execute(),
      this.db
        .selectFrom('cards')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .executeTakeFirst(),
    ]);
    return {
      cards: rows,
      total: Number(totalRow?.count ?? 0),
      page: safePage,
      pageSize: safeSize,
    };
  }

  async search(query: string, limit = 10): Promise<CardRow[]> {
    const normalized = normalizeCardName(query);
    if (!normalized) return [];
    const escaped = normalized.replace(/[\\%_]/g, '\\$&');
    return this.db
      .selectFrom('cards')
      .selectAll()
      .where('normalized_name', 'like', `%${escaped}%`)
      .orderBy('id', 'asc')
      .limit(Math.min(20, Math.max(1, limit)))
      .execute();
  }
}
