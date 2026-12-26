import { z } from 'zod';

const unixTime = z.number().int().nonnegative();

const marketSchema = z.object({
  league: z.string(),
  market_pair: z.array(z.string()).length(2),
  volume_traded: z.record(z.string(), z.number().int().nonnegative()),
});

export const exchangeResponseSchema = z.object({
  next_change_id: unixTime,
  markets: z.array(marketSchema),
});

export type Market = z.infer<typeof marketSchema>;
export type ExchangeResponse = z.infer<typeof exchangeResponseSchema>;
