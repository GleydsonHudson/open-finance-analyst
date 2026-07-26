import type { Money, Position } from "../contracts.js";

export type DateRange = { start: string; end: string };
export type BrokerAccount = { id: string; name: string; currency?: string };
export type BrokerBalance = { accountId: string; amount: Money };
export type BrokerTransaction = { id: string; accountId: string; date: string; type: string; amount?: Money; symbol?: string; quantity?: number };

export interface BrokerAdapter {
  listAccounts(): Promise<BrokerAccount[]>;
  getBalances(accountId: string): Promise<BrokerBalance[]>;
  getPositions(accountId: string): Promise<Position[]>;
  getTransactions(accountId: string, range: DateRange): Promise<BrokerTransaction[]>;
}
