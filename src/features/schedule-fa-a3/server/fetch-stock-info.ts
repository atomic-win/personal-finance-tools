import { createServerFn } from '@tanstack/react-start';
import { DateTime } from 'luxon';
import YahooFinance from 'yahoo-finance2';
import { z } from 'zod';
import type { Dividend } from '@/features/schedule-fa-a3/lib/types';

const yf = new YahooFinance();

const stockInfoInputSchema = z.object({
	symbol: z.string().min(1),
});

export const fetchStockInfo = createServerFn({ method: 'GET' })
	.inputValidator(stockInfoInputSchema)
	.handler(async ({ data }) => {
		const { symbol } = data;

		const today = DateTime.now().toISODate() ?? '2025-12-31';

		const [quoteSummary, chartData, dividendChart] = await Promise.all([
			yf.quoteSummary(symbol, {
				modules: ['price', 'quoteType', 'summaryProfile'],
			}),
			yf.chart(symbol, { period1: '2000-01-01', period2: today }),
			fetchDividends(symbol),
		]);

		const price = quoteSummary.price;
		const quoteType = quoteSummary.quoteType;
		const profile = quoteSummary.summaryProfile;

		const dailyPrices = (chartData.quotes ?? []).map((q) => ({
			date: formatDate(q.date),
			price: q.close ?? 0,
		}));

		return {
			symbol,
			name: price?.longName ?? quoteType?.longName ?? symbol,
			exchange: price?.exchangeName ?? quoteType?.exchange ?? '',
			currency: price?.currency ?? chartData.meta?.currency ?? 'USD',
			country:
				profile?.country ?? getCountryFromExchange(price?.exchangeName ?? ''),
			countryCode:
				getCountryCodeFromCountry(profile?.country ?? '') ||
				getCountryCodeFromExchange(price?.exchangeName ?? ''),
			address: profile?.address1 ?? '',
			city: profile?.city ?? '',
			state: profile?.state ?? '',
			zip: profile?.zip ?? '',
			dailyPrices,
			dividends: dividendChart,
		};
	});

const dividendSchema = z.array(
	z.object({
		date: z.iso.date(),
		declarationDate: z.iso.date().nullish(),
		recordDate: z.iso.date().nullish(),
		paymentDate: z.iso.date().nullish(),
		unadjustedValue: z.number(),
		currency: z.string(),
	})
);

const exchanges: Record<string, string> = {
	L: 'LSE',
	T: 'TSE',
	DE: 'XETRA',
	HK: 'HK',
	AX: 'AU',
	TO: 'TO',
};

async function fetchDividends(symbol: string): Promise<Dividend[] | null> {
	const [ticker, suffix] = symbol.split('.');
	const exchange = suffix ? exchanges[suffix] : 'US';
	if (!exchange) return null;

	try {
		const response = await fetch(
			`https://eodhd.com/api/div/${encodeURIComponent(ticker)}.${exchange}?api_token=demo&fmt=json`
		);
		if (!response.ok) return null;

		return dividendSchema.parse(await response.json()).map((d) => ({
			exDate: d.date,
			declarationDate: d.declarationDate ?? null,
			recordDate: d.recordDate ?? null,
			paymentDate: d.paymentDate ?? null,
			amount: d.unadjustedValue,
			currency: d.currency,
		}));
	} catch {
		return null;
	}
}

function formatDate(date: Date): string {
	return DateTime.fromJSDate(date).toISODate() ?? '';
}

const exchangeCountryMap: Record<string, { country: string; code: string }> = {
	NMS: { country: 'United States', code: 'US' },
	NGM: { country: 'United States', code: 'US' },
	NYQ: { country: 'United States', code: 'US' },
	NYSE: { country: 'United States', code: 'US' },
	NASDAQ: { country: 'United States', code: 'US' },
	NasdaqGS: { country: 'United States', code: 'US' },
	NasdaqGM: { country: 'United States', code: 'US' },
	NasdaqCM: { country: 'United States', code: 'US' },
	LSE: { country: 'United Kingdom', code: 'GB' },
	TSE: { country: 'Japan', code: 'JP' },
	XETRA: { country: 'Germany', code: 'DE' },
	HKSE: { country: 'Hong Kong', code: 'HK' },
	ASX: { country: 'Australia', code: 'AU' },
	TSX: { country: 'Canada', code: 'CA' },
};

function getCountryFromExchange(exchange: string): string {
	return exchangeCountryMap[exchange]?.country ?? 'United States';
}

function getCountryCodeFromExchange(exchange: string): string {
	return exchangeCountryMap[exchange]?.code ?? 'US';
}

const countryCodeMap: Record<string, string> = {
	'United States': 'US',
	'United Kingdom': 'GB',
	Japan: 'JP',
	Germany: 'DE',
	'Hong Kong': 'HK',
	Australia: 'AU',
	Canada: 'CA',
	France: 'FR',
	Switzerland: 'CH',
	Netherlands: 'NL',
	India: 'IN',
	China: 'CN',
	Singapore: 'SG',
	Ireland: 'IE',
	Sweden: 'SE',
};

function getCountryCodeFromCountry(country: string): string {
	return countryCodeMap[country] ?? '';
}
