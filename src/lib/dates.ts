const formatters = new Map<string, Intl.DateTimeFormat>();

/** Like `date.toLocaleDateString(locale, options)`, which makes a new formatter on every call: too slow for a list on a phone. */
export function formatDay(date: Date, locale: string, options: Intl.DateTimeFormatOptions): string {
	const key = `${locale} ${JSON.stringify(options)}`;
	let formatter = formatters.get(key);
	if (!formatter) formatters.set(key, (formatter = new Intl.DateTimeFormat(locale, options)));
	return formatter.format(date);
}
