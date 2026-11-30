import { z } from 'zod';
import { frames, validSymbol } from './market.mjs';
import { newsSources } from './integrations.mjs';
import { supportedProviders } from './providers.mjs';

export const pair = z.string().refine(validSymbol);
export const timeframe = z.enum(Object.keys(frames));
export const telegramId = z.string().regex(/^[1-9]\d{0,15}$/);
export const loginBody = z.strictObject({
  username: z.string().min(1).max(128),
  password: z.string().min(1).max(256)
});
export const passwordBody = z.strictObject({
  oldPassword: z.string().min(1).max(256),
  newPassword: z.string().min(12).max(256)
});
export const marketSelection = z.strictObject({ symbol: pair, timeframe });
export const paperOrder = z.strictObject({
  symbol: pair, direction: z.enum(['LONG','SHORT']),
  stop: z.number().positive().max(1e9), target: z.number().positive().max(1e9)
});
export const resetPaper = z.strictObject({ confirm: z.literal('RESET') });
export const resourceId = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().positive());
const fee = z.number().min(0).max(.05);
const risk = z.number().min(.001).max(.1);
export const settingsBody = z.object({
  theme:z.enum(['dark','light']),
  language:z.enum(['az','en']),
  enabled:z.boolean(),
  interval:z.int().min(60).max(86400),
  symbols:z.array(pair).min(1).max(500),
  timeframes:z.array(timeframe).min(1).max(Object.keys(frames).length),
  minimum:z.number().min(0).max(100),
  risk, dailyLoss:z.number().min(.01).max(30), fee, slippage:fee,
  telegramIds:z.array(telegramId).max(50),
  newsSources:z.array(z.enum(newsSources)).max(newsSources.length),
  notifications:z.object({signals:z.boolean(),system:z.boolean(),reports:z.boolean(),market:z.boolean()}),
  provider:z.enum(supportedProviders)
});
export const backtestBody = marketSelection.extend({
  strategy:z.enum(['standard','strict']),
  balance:z.number().min(1).max(1e7), risk, fee, slippage:fee,
  start:z.int().min(1483228800000), end:z.int().positive()
}).refine(({start,end,timeframe:frame}) => {
  const now=Date.now(), interval=frames[frame];
  return start<=now && end>=start+interval && end<=now+86400000 && end-start<=interval*9750;
});
export function validated(schema, value, message='Invalid request') {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(message);
  return result.data;
}
