export const ACCOUNT_TYPES = {
  ftmo_phase1: 'FTMO Phase 1',
  ftmo_phase2: 'FTMO Phase 2',
  ftmo_funded: 'FTMO Funded',
  personal: 'Personal',
  backtest: 'Backtest',
} as const;

export type AccountType = keyof typeof ACCOUNT_TYPES;

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  platform: string;
  mt5_login: string | null;
  starting_balance: number | null;
  currency: string;
  archived: boolean;
  created_at: string;
}

export const TAG_KINDS = {
  emotion: 'Emotions',
  confluence: 'Confluences',
  poi_type: 'POI types',
  secondary_poi: 'Secondary POI',
  killzone: 'Killzones',
  mistake: 'Mistakes',
} as const;

export type TagKind = keyof typeof TAG_KINDS;

export interface Tag {
  id: string;
  kind: TagKind;
  label: string;
  sort: number;
  archived: boolean;
}

export type AccountInput = Pick<
  Account,
  'name' | 'type' | 'platform' | 'mt5_login' | 'starting_balance' | 'currency'
>;
